#!/usr/bin/env node
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(ROOT, "package.json"));
const anchor = require("@coral-xyz/anchor");
const {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
} = require("@solana/web3.js");
const { TOKEN_PROGRAM_ID, ASSOCIATED_TOKEN_PROGRAM_ID, getAssociatedTokenAddressSync } = require("@solana/spl-token");

const USAGE = `CoMargin devnet end-to-end test (real signed transactions).

Usage:
  node scripts/devnet-e2e.mjs <walletA.json> <walletB.json> [options]
  E2E_WALLETS=<walletA.json>,<walletB.json> node scripts/devnet-e2e.mjs [options]

Both wallets trade; each one also acts as the permissionless keeper for the other.
Each wallet needs roughly 0.1 devnet SOL (fees plus basket rent, which the program never returns).

Options:
  --faucet <usdc>        test USDC to claim per wallet (default 5000)
  --trigger-wait <sec>   max seconds to wait for a live trigger to cross (default 240)
  --band-bps <bps>       distance of the live leg trigger from the current price (default 2)
  --basket-band <usdc>   distance of the live basket PnL trigger from the current PnL (default 0.20)
  --skip <list>          comma separated phases to skip: faucet,negative,matrix,trigger,variants,cleanup
  --read-only            only run the setup checks, send nothing
  --out <file>           also write all results as JSON to this file

Env:
  RPC_URL          devnet RPC (default: rpcUrl in src/lib/basket/deployment.json)
  E2E_RPC_GAP_MS   minimum gap between RPC requests in ms (default 300)`;

function parseArgs(argv) {
  const opts = {
    wallets: [],
    faucet: 5000,
    triggerWait: 240,
    bandBps: 2,
    basketBand: 0.2,
    skip: new Set(),
    readOnly: false,
    out: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value == null) throw new Error(`missing value for ${arg}`);
      return value;
    };
    if (arg === "--help" || arg === "-h") {
      console.log(USAGE);
      process.exit(0);
    } else if (arg === "--faucet") opts.faucet = Number(next());
    else if (arg === "--trigger-wait") opts.triggerWait = Number(next());
    else if (arg === "--band-bps") opts.bandBps = Number(next());
    else if (arg === "--basket-band") opts.basketBand = Number(next());
    else if (arg === "--skip") next().split(",").forEach((phase) => opts.skip.add(phase.trim()));
    else if (arg === "--read-only") opts.readOnly = true;
    else if (arg === "--out") opts.out = resolve(next());
    else if (arg.startsWith("--")) throw new Error(`unknown option ${arg}`);
    else opts.wallets.push(arg);
  }
  if (opts.wallets.length === 0 && process.env.E2E_WALLETS) {
    opts.wallets = process.env.E2E_WALLETS.split(",").map((item) => item.trim()).filter(Boolean);
  }
  opts.wallets = opts.wallets.map((path) => (path.startsWith("~/") ? join(homedir(), path.slice(2)) : resolve(path)));
  if (opts.wallets.length !== 2) {
    console.error(USAGE);
    process.exit(2);
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
const deployment = JSON.parse(readFileSync(join(ROOT, "src/lib/basket/deployment.json"), "utf8"));
const idl = JSON.parse(readFileSync(join(ROOT, "src/lib/basket/idl/basket.json"), "utf8"));

const RPC_URL = process.env.RPC_URL ?? deployment.rpcUrl;
const RPC_GAP = Number(process.env.E2E_RPC_GAP_MS ?? 300);
const PROGRAM_ID = new PublicKey(deployment.programId);
const CONFIG = new PublicKey(deployment.config);
const USDC_MINT = new PublicKey(deployment.usdcMint);
const VAULT = new PublicKey(deployment.vault);
const DEVNET_GENESIS = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const PYTH_RECEIVER = "rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ";
const PYTH_DISC = Buffer.from("22f123639d7ef4cd", "hex");
const EXPLORER = ["https:", "", "explorer.solana.com", "tx"].join("/");
const BASKET_SIZE = 238;
const BASKET_TARGET = 255;
const SCALE = 1_000_000n;
const BPS = 10_000n;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const big = (value) => BigInt(value.toString());
const bn = (value) => new anchor.BN(value.toString());
const usdc = (amount) => BigInt(Math.round(amount * 1e6));
const b58 = (key) => (typeof key === "string" ? key : key.toBase58());
const explorer = (sig) => `${EXPLORER}/${sig}?cluster=devnet`;
const stamp = () => new Date().toISOString().slice(11, 19);
const log = (...parts) => console.log(stamp(), ...parts);
const variant = (value) => Object.keys(value)[0];
const abs = (value) => (value < 0n ? -value : value);
const maxBig = (a, b) => (a > b ? a : b);
const minBig = (a, b) => (a < b ? a : b);
const bpsDiff = (a, b) => (b === 0n ? 0 : Number((abs(a - b) * 1_000_000n) / b) / 100);

function fmt(value) {
  const n = BigInt(value);
  const sign = n < 0n ? "-" : "";
  const a = abs(n);
  return `${sign}${a / SCALE}.${(a % SCALE).toString().padStart(6, "0")}`;
}

const sizeFor = (notional, price) => (notional * SCALE) / price;
const notionalOf = (size, price) => (size * price) / SCALE;
function legPnl(dir, size, entry, price) {
  const pnl = ((price - entry) * size) / SCALE;
  return dir === "long" ? pnl : -pnl;
}

let lastRpc = 0;
let gate = Promise.resolve();
const rpcStats = { calls: 0, limited: 0, retries: 0 };
function rpcTurn() {
  const turn = gate.then(async () => {
    const wait = lastRpc + RPC_GAP - Date.now();
    if (wait > 0) await sleep(wait);
    lastRpc = Date.now();
  });
  gate = turn.catch(() => {});
  return turn;
}
const backoff = (attempt) => Math.min(20_000, 800 * 2 ** attempt) + Math.floor(Math.random() * 400);
async function rpcFetch(input, init) {
  for (let attempt = 0; ; attempt++) {
    await rpcTurn();
    rpcStats.calls++;
    let response;
    try {
      response = await fetch(input, init);
    } catch (error) {
      if (attempt >= 6) throw error;
      rpcStats.retries++;
      await sleep(backoff(attempt));
      continue;
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 8) {
      if (response.status === 429) rpcStats.limited++;
      rpcStats.retries++;
      await sleep(backoff(attempt));
      continue;
    }
    return response;
  }
}

const connection = new Connection(RPC_URL, { commitment: "confirmed", fetch: rpcFetch, disableRetryOnRateLimit: true });
const program = new anchor.Program(idl, { connection });
const parser = new anchor.EventParser(PROGRAM_ID, program.coder);

function loadWallet(name, path) {
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
  return { name, kp, pk: kp.publicKey, ata: getAssociatedTokenAddressSync(USDC_MINT, kp.publicKey) };
}

const M = Object.fromEntries(
  deployment.markets.map((market) => [
    market.symbol,
    {
      index: market.index,
      symbol: market.symbol,
      kind: market.oracleKind,
      address: new PublicKey(market.address),
      oracle: new PublicKey(market.oracle),
      feedId: null,
    },
  ]),
);
const SYMBOL_BY_MARKET = Object.fromEntries(Object.values(M).map((market) => [b58(market.address), market.symbol]));

function u64le(value) {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64LE(BigInt(value));
  return buffer;
}
const basketPda = (owner, id) =>
  PublicKey.findProgramAddressSync([Buffer.from("basket"), owner.toBuffer(), u64le(id)], PROGRAM_ID)[0];

const tokenAmount = (info) => (info && info.data.length >= 72 ? info.data.readBigUInt64LE(64) : null);

function decodeBasket(data) {
  const acc = program.coder.accounts.decode("basket", data);
  return {
    owner: b58(acc.owner),
    id: big(acc.id),
    dir: variant(acc.direction),
    status: variant(acc.status),
    leverage: acc.leverage,
    deposit: big(acc.deposit),
    collateral: big(acc.collateral),
    legs: acc.legs.map((leg) => ({
      market: b58(leg.market),
      size: big(leg.size),
      entry: big(leg.entryPrice),
      margin: big(leg.margin),
      tp: big(leg.tpPrice),
      sl: big(leg.slPrice),
      isOpen: leg.isOpen,
    })),
    tpPnl: big(acc.tpPnl),
    slPnl: big(acc.slPnl),
    openedAt: Number(acc.openedAt.toString()),
  };
}

function decodeMarket(data) {
  const acc = program.coder.accounts.decode("market", data);
  return {
    index: acc.index,
    symbol: Buffer.from(acc.symbol).toString("utf8").replace(/\0+$/, ""),
    kind: variant(acc.oracleKind),
    oracle: b58(acc.oracle),
    feedId: Buffer.from(acc.feedId),
    oiLong: big(acc.oiLong),
    oiShort: big(acc.oiShort),
  };
}

function readOracle(symbol, info) {
  const market = M[symbol];
  if (!info) return { error: "oracle account missing" };
  const d = info.data;
  const now = Math.floor(Date.now() / 1000);
  if (market.kind === "mock") {
    const publishTime = Number(d.readBigInt64LE(48));
    return { price: d.readBigUInt64LE(40), publishTime, age: now - publishTime };
  }
  if (b58(info.owner) !== PYTH_RECEIVER) return { error: "not owned by the Pyth receiver" };
  if (!d.subarray(0, 8).equals(PYTH_DISC)) return { error: "not a PriceUpdateV2" };
  if (d[40] !== 1) return { error: "price update not fully verified" };
  if (market.feedId && !d.subarray(41, 73).equals(market.feedId)) return { error: "feed id mismatch" };
  const raw = d.readBigInt64LE(73);
  const expo = d.readInt32LE(89);
  const publishTime = Number(d.readBigInt64LE(93));
  const shift = 6 + expo;
  const price = shift >= 0 ? raw * 10n ** BigInt(shift) : raw / 10n ** BigInt(-shift);
  return { price, publishTime, age: now - publishTime };
}

async function snapshot({ wallets = [], baskets = [], syms = [] } = {}) {
  const keys = [
    VAULT,
    ...wallets.map((wallet) => wallet.ata),
    ...baskets.map((basket) => basket.address),
    ...syms.map((symbol) => M[symbol].oracle),
    ...syms.map((symbol) => M[symbol].address),
  ];
  const { context, value } = await connection.getMultipleAccountsInfoAndContext(keys, "confirmed");
  let i = 0;
  const out = { slot: context.slot, vault: tokenAmount(value[i++]), usdc: new Map(), basket: new Map(), price: new Map(), market: new Map() };
  for (const wallet of wallets) out.usdc.set(wallet.name, tokenAmount(value[i++]));
  for (const basket of baskets) {
    const info = value[i++];
    out.basket.set(b58(basket.address), info ? decodeBasket(info.data) : null);
  }
  for (const symbol of syms) out.price.set(symbol, readOracle(symbol, value[i++]));
  for (const symbol of syms) {
    const info = value[i++];
    out.market.set(symbol, info ? decodeMarket(info.data) : null);
  }
  return out;
}

function failureOf(err, logs) {
  if (!err) return null;
  const anchorLine = logs.find((line) => line.includes("AnchorError"));
  if (anchorLine) {
    const match = anchorLine.match(/Error Code: (\w+)\. Error Number: (\d+)\. Error Message: (.*)$/);
    if (match) {
      return {
        name: match[1],
        code: Number(match[2]),
        message: match[3].replace(/\.$/, ""),
        text: anchorLine.replace(/^Program log: /, ""),
      };
    }
  }
  const custom = err?.InstructionError?.[1]?.Custom;
  const known = custom != null ? idl.errors.find((item) => item.code === custom) : null;
  if (known) return { name: known.name, code: custom, message: known.msg, text: `custom program error ${custom}: ${known.msg}` };
  const hints = logs.filter((line) => /already in use|insufficient|failed|Error/i.test(line));
  let name = JSON.stringify(err);
  if (logs.some((line) => /already in use/.test(line))) name = "AccountAlreadyInUse";
  else if (logs.some((line) => /insufficient funds/i.test(line))) name = "InsufficientFunds";
  return { name, code: custom ?? null, message: hints.join(" | "), text: hints.join(" | ") || JSON.stringify(err) };
}

function eventsOf(logs) {
  const events = [];
  try {
    for (const event of parser.parseLogs(logs)) {
      events.push({ name: event.name.charAt(0).toLowerCase() + event.name.slice(1), data: event.data });
    }
  } catch {}
  return events;
}

function tokenDeltas(info) {
  const out = new Map();
  if (!info?.meta) return out;
  const message = info.transaction.message;
  const keys = (message.staticAccountKeys ?? message.accountKeys).map(b58);
  for (const entry of info.meta.preTokenBalances ?? []) {
    out.set(keys[entry.accountIndex], -BigInt(entry.uiTokenAmount.amount));
  }
  for (const entry of info.meta.postTokenBalances ?? []) {
    const key = keys[entry.accountIndex];
    out.set(key, (out.get(key) ?? 0n) + BigInt(entry.uiTokenAmount.amount));
  }
  return out;
}
const delta = (res, key) => res.deltas.get(b58(key)) ?? 0n;

const fees = new Map();
async function waitFor(sig, raw, lastValidBlockHeight) {
  const started = Date.now();
  for (let i = 1; ; i++) {
    await sleep(1500);
    const status = (await connection.getSignatureStatuses([sig])).value[0];
    if (status && (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized")) return status;
    if (i % 4 === 0) {
      const height = await connection.getBlockHeight("confirmed");
      if (height > lastValidBlockHeight) throw new Error(`transaction ${sig} expired before it landed`);
      await connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
    }
    if (Date.now() - started > 120_000) throw new Error(`transaction ${sig} not confirmed after 120s`);
  }
}

async function fetchTx(sig) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const info = await connection.getTransaction(sig, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
    if (info) return info;
    await sleep(1500);
  }
  return null;
}

async function sendTx(signers, instructions) {
  const latest = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({
    feePayer: signers[0].publicKey,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(...instructions);
  tx.sign(...signers);
  const raw = tx.serialize();
  const sig = await connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 5 });
  const status = await waitFor(sig, raw, latest.lastValidBlockHeight);
  const info = await fetchTx(sig);
  const logs = info?.meta?.logMessages ?? [];
  const err = info?.meta?.err ?? status.err ?? null;
  const payer = b58(signers[0].publicKey);
  fees.set(payer, (fees.get(payer) ?? 0) + (info?.meta?.fee ?? 0));
  return {
    sig,
    ok: !err,
    err,
    logs,
    slot: info?.slot,
    events: eventsOf(logs),
    deltas: tokenDeltas(info),
    failure: failureOf(err, logs),
  };
}

async function simulate(signer, instructions) {
  const message = new TransactionMessage({
    payerKey: signer.publicKey,
    recentBlockhash: PublicKey.default.toBase58(),
    instructions,
  }).compileToV0Message();
  const result = await connection.simulateTransaction(new VersionedTransaction(message), {
    sigVerify: false,
    replaceRecentBlockhash: true,
    commitment: "confirmed",
  });
  const logs = result.value.logs ?? [];
  return { err: result.value.err, logs, failure: failureOf(result.value.err, logs) };
}

class Checks {
  constructor() {
    this.items = [];
  }
  eq(name, got, want) {
    const ok = String(got) === String(want);
    this.items.push({ name, ok, got: String(got), want: String(want) });
    return ok;
  }
  ok(name, condition, got = "") {
    this.items.push({ name, ok: Boolean(condition), got: String(got) });
    return Boolean(condition);
  }
  get pass() {
    return this.items.every((item) => item.ok);
  }
  failed() {
    return this.items
      .filter((item) => !item.ok)
      .map((item) => `${item.name} (got ${item.got}${item.want !== undefined ? `, want ${item.want}` : ""})`)
      .join("; ");
  }
}

const rows = [];
function record({ phase, step, wallet, expect = "ok", res = null, checks = null, note = "", result = null, error = "" }) {
  const wanted = [].concat(expect);
  let outcome = result;
  if (!outcome) {
    if (!res) outcome = "FAIL";
    else if (expect === "ok") outcome = res.ok && (!checks || checks.pass) ? "PASS" : "FAIL";
    else outcome = !res.ok && wanted.includes(res.failure?.name) ? "PASS" : "FAIL";
  }
  let detail = note;
  if (res?.ok && expect !== "ok") detail = `unexpectedly succeeded${detail ? `; ${detail}` : ""}`;
  if (checks && !checks.pass) detail = `${detail}${detail ? "; " : ""}checks failed: ${checks.failed()}`;
  const row = {
    n: rows.length + 1,
    phase,
    step,
    wallet,
    expect: wanted.join("|"),
    result: outcome,
    sig: res?.sig ?? null,
    error: res && !res.ok ? res.failure?.text ?? "" : error,
    detail,
    checks: checks ? checks.items.length : 0,
  };
  rows.push(row);
  log(
    `${outcome.padEnd(4)} [${phase}] ${wallet} ${step}${row.sig ? ` | ${row.sig}` : ""}${row.error ? ` | ${row.error}` : ""}${detail ? ` | ${detail}` : ""}`,
  );
  return row;
}

async function guarded(meta, task) {
  try {
    return await task();
  } catch (error) {
    record({ ...meta, result: "FAIL", error: `exception: ${error.message}` });
    return null;
  }
}

const ix = {
  faucet: (user, amount) =>
    program.methods
      .faucet(bn(amount))
      .accountsStrict({
        user,
        config: CONFIG,
        usdcMint: USDC_MINT,
        userUsdc: getAssociatedTokenAddressSync(USDC_MINT, user),
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction(),
  open: (owner, id, dir, a, b, marginA, marginB, override = {}) =>
    program.methods
      .openBasket(bn(id), dir === "long" ? { long: {} } : { short: {} }, bn(marginA), bn(marginB))
      .accountsStrict({
        owner,
        config: CONFIG,
        basket: basketPda(owner, id),
        marketA: M[a].address,
        oracleA: M[a].oracle,
        marketB: M[b].address,
        oracleB: M[b].oracle,
        vault: VAULT,
        ownerUsdc: getAssociatedTokenAddressSync(USDC_MINT, owner),
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        ...override,
      })
      .instruction(),
  manage: (method, args, signer, basket, override = {}) =>
    program.methods[method](...args)
      .accountsStrict({
        owner: signer,
        config: CONFIG,
        basket: basket.address,
        marketA: M[basket.syms[0]].address,
        oracleA: M[basket.syms[0]].oracle,
        marketB: M[basket.syms[1]].address,
        oracleB: M[basket.syms[1]].oracle,
        vault: VAULT,
        ownerUsdc: getAssociatedTokenAddressSync(USDC_MINT, signer),
        tokenProgram: TOKEN_PROGRAM_ID,
        ...override,
      })
      .instruction(),
  keeper: (method, keeper, basket, override = {}) =>
    program.methods[method]()
      .accountsStrict({
        keeper,
        config: CONFIG,
        basket: basket.address,
        marketA: M[basket.syms[0]].address,
        oracleA: M[basket.syms[0]].oracle,
        marketB: M[basket.syms[1]].address,
        oracleB: M[basket.syms[1]].oracle,
        vault: VAULT,
        ownerUsdc: basket.owner.ata,
        keeperUsdc: getAssociatedTokenAddressSync(USDC_MINT, keeper),
        tokenProgram: TOKEN_PROGRAM_ID,
        ...override,
      })
      .instruction(),
};

let CFG = null;

async function setup(wallets) {
  const phase = "setup";
  const genesis = await connection.getGenesisHash();
  if (genesis !== DEVNET_GENESIS) throw new Error(`RPC ${RPC_URL} is not devnet (genesis ${genesis}); refusing to run`);
  log(`devnet confirmed, rpc ${RPC_URL}`);

  const pda = (...seeds) => PublicKey.findProgramAddressSync(seeds, PROGRAM_ID)[0];
  const c0 = new Checks();
  c0.eq("config PDA", b58(pda(Buffer.from("config"))), b58(CONFIG));
  c0.eq("usdc mint PDA", b58(pda(Buffer.from("usdc"))), b58(USDC_MINT));
  c0.eq("vault PDA", b58(pda(Buffer.from("vault"))), b58(VAULT));
  for (const market of Object.values(M)) {
    c0.eq(`market ${market.symbol} PDA`, b58(pda(Buffer.from("market"), Buffer.from([market.index]))), b58(market.address));
  }
  record({ phase, step: "deployment.json addresses match PDA derivation", wallet: "-", result: c0.pass ? "PASS" : "FAIL", checks: c0, note: c0.pass ? "" : c0.failed() });

  const markets = Object.values(M);
  const keys = [PROGRAM_ID, CONFIG, USDC_MINT, VAULT, ...markets.map((m) => m.address), ...markets.map((m) => m.oracle)];
  const infos = await connection.getMultipleAccountsInfo(keys, "confirmed");
  const [programInfo, configInfo, mintInfo, vaultInfo] = infos;
  const c1 = new Checks();
  c1.ok("program account executable", programInfo?.executable, programInfo ? "present" : "missing");
  const cfg = program.coder.accounts.decode("config", configInfo.data);
  CFG = {
    admin: b58(cfg.admin),
    leverage: cfg.leverage,
    mmrBps: cfg.mmrBps,
    liqRewardBps: cfg.liqRewardBps,
    maxPriceAge: cfg.maxPriceAge,
    faucetCap: big(cfg.faucetCap),
    marketCount: cfg.marketCount,
  };
  c1.eq("config.usdc_mint", b58(cfg.usdcMint), b58(USDC_MINT));
  c1.eq("config.vault", b58(cfg.vault), b58(VAULT));
  c1.eq("config.leverage", CFG.leverage, deployment.leverage);
  c1.eq("config.mmr_bps", CFG.mmrBps, deployment.mmrBps);
  c1.eq("config.max_price_age", CFG.maxPriceAge, deployment.maxPriceAge);
  c1.eq("config.market_count", CFG.marketCount, deployment.markets.length);
  const mintAuthority = mintInfo.data.readUInt32LE(0) === 1 ? b58(new PublicKey(mintInfo.data.subarray(4, 36))) : "none";
  c1.eq("usdc mint authority is config PDA", mintAuthority, b58(CONFIG));
  c1.eq("usdc decimals", mintInfo.data[44], 6);
  c1.eq("vault mint", b58(new PublicKey(vaultInfo.data.subarray(0, 32))), b58(USDC_MINT));
  c1.eq("vault authority is config PDA", b58(new PublicKey(vaultInfo.data.subarray(32, 64))), b58(CONFIG));
  markets.forEach((market, i) => {
    const decoded = decodeMarket(infos[4 + i].data);
    market.feedId = decoded.feedId;
    c1.eq(`market ${market.symbol} symbol`, decoded.symbol, market.symbol);
    c1.eq(`market ${market.symbol} oracle`, decoded.oracle, b58(market.oracle));
    c1.eq(`market ${market.symbol} kind`, decoded.kind, market.kind);
  });
  record({
    phase,
    step: "on-chain config, mint, vault and markets match deployment.json",
    wallet: "-",
    result: c1.pass ? "PASS" : "FAIL",
    checks: c1,
    note: `admin ${CFG.admin}, leverage ${CFG.leverage}x, mmr ${CFG.mmrBps} bps, liq reward ${CFG.liqRewardBps} bps, max price age ${CFG.maxPriceAge}s, faucet cap ${fmt(CFG.faucetCap)} USDC, vault ${fmt(tokenAmount(vaultInfo))} USDC`,
  });

  const priceNotes = [];
  const c2 = new Checks();
  const c3 = new Checks();
  markets.forEach((market, i) => {
    const reading = readOracle(market.symbol, infos[4 + markets.length + i]);
    if (reading.error) {
      (market.kind === "pyth" ? c2 : c3).ok(`${market.symbol} oracle readable`, false, reading.error);
      return;
    }
    priceNotes.push(`${market.symbol} ${fmt(reading.price)} (age ${reading.age}s)`);
    if (market.kind === "pyth") c2.ok(`${market.symbol} fresh`, reading.age <= CFG.maxPriceAge, `${reading.age}s`);
    else c3.ok(`${market.symbol} stale`, reading.age > CFG.maxPriceAge, `${reading.age}s`);
  });
  record({ phase, step: "Pyth SOL/ETH/BTC prices are fresh", wallet: "-", result: c2.pass ? "PASS" : "FAIL", checks: c2, note: priceNotes.join(", ") });
  record({
    phase,
    step: "demo SOL-D/ETH-D prices are stale (admin has not pushed a price)",
    wallet: "-",
    result: c3.pass ? "PASS" : "FAIL",
    checks: c3,
  });

  for (const wallet of wallets) {
    wallet.solStart = await connection.getBalance(wallet.pk, "confirmed");
    log(`${wallet.name} ${b58(wallet.pk)} SOL ${(wallet.solStart / 1e9).toFixed(6)}`);
    if (wallet.solStart < 0.05e9) throw new Error(`${wallet.name} has less than 0.05 SOL; fund it on devnet first`);
  }
}

async function overview(tag) {
  const accounts = await connection.getProgramAccounts(PROGRAM_ID, {
    commitment: "confirmed",
    filters: [{ dataSize: BASKET_SIZE }],
  });
  const markets = Object.values(M);
  const infos = await connection.getMultipleAccountsInfo(
    [VAULT, ...markets.map((m) => m.address), ...markets.map((m) => m.oracle)],
    "confirmed",
  );
  const vault = tokenAmount(infos[0]);
  const marketState = Object.fromEntries(markets.map((m, i) => [m.symbol, decodeMarket(infos[1 + i].data)]));
  const prices = Object.fromEntries(markets.map((m, i) => [m.symbol, readOracle(m.symbol, infos[1 + markets.length + i])]));
  const counts = { open: 0, closed: 0, liquidated: 0 };
  let owed = 0n;
  let openDeposits = 0n;
  let underwater = 0;
  const entryOi = Object.fromEntries(markets.map((m) => [m.symbol, { long: 0n, short: 0n }]));
  for (const { account } of accounts) {
    let basket;
    try {
      basket = decodeBasket(account.data);
    } catch {
      continue;
    }
    counts[basket.status] = (counts[basket.status] ?? 0) + 1;
    if (basket.status !== "open") continue;
    openDeposits += basket.deposit;
    let equity = basket.collateral;
    for (const leg of basket.legs) {
      if (!leg.isOpen) continue;
      const symbol = SYMBOL_BY_MARKET[leg.market];
      entryOi[symbol][basket.dir] += notionalOf(leg.size, leg.entry);
      equity += legPnl(basket.dir, leg.size, leg.entry, prices[symbol].price ?? leg.entry);
    }
    if (equity < 0n) underwater++;
    owed += maxBig(equity, 0n);
  }
  const oiRows = markets.map((m) => {
    const state = marketState[m.symbol];
    return `${m.symbol} oi_long ${fmt(state.oiLong)} (open legs at entry ${fmt(entryOi[m.symbol].long)}), oi_short ${fmt(state.oiShort)} (open legs at entry ${fmt(entryOi[m.symbol].short)})`;
  });
  const summary = {
    tag,
    baskets: accounts.length,
    counts,
    openDeposits: fmt(openDeposits),
    owedIfAllClosedNow: fmt(owed),
    underwaterOpenBaskets: underwater,
    vault: fmt(vault),
    oi: oiRows,
  };
  log(
    `overview ${tag}: ${accounts.length} baskets (open ${counts.open}, closed ${counts.closed}, liquidated ${counts.liquidated}), vault ${fmt(vault)} USDC, owed to open baskets at current prices ${fmt(owed)} USDC`,
  );
  for (const line of oiRows) log(`  ${line}`);
  return summary;
}

async function doFaucet(phase, wallet, amount, expect = "ok") {
  return guarded({ phase, step: `faucet ${fmt(amount)} USDC`, wallet: wallet.name, expect }, async () => {
    const pre = await snapshot({ wallets: [wallet] });
    const before = pre.usdc.get(wallet.name);
    const res = await sendTx([wallet.kp], [await ix.faucet(wallet.pk, amount)]);
    const checks = new Checks();
    let note = "";
    if (res.ok) {
      const post = await snapshot({ wallets: [wallet] });
      const after = post.usdc.get(wallet.name);
      checks.eq("ATA received amount (tx meta)", delta(res, wallet.ata), amount);
      checks.eq("ATA balance delta (reads)", (after ?? 0n) - (before ?? 0n), amount);
      checks.eq("vault untouched", delta(res, VAULT), 0n);
      note = `ATA ${before == null ? "created by faucet (init_if_needed)" : "already existed"}, balance ${fmt(before ?? 0n)} -> ${fmt(after)}`;
    }
    record({ phase, step: `faucet ${fmt(amount)} USDC`, wallet: wallet.name, expect, res, checks, note });
    return res;
  });
}

function splitMargins(total, split) {
  const amount = usdc(total);
  const first = (amount * BigInt(split[0])) / 100n;
  return [first, amount - first];
}

function openNote(handle, basket, res) {
  return `basket ${b58(handle.address)} id ${handle.id} ${basket.dir} ${handle.syms[0]} @ ${fmt(basket.legs[0].entry)} x ${fmt(basket.legs[0].size)}, ${handle.syms[1]} @ ${fmt(basket.legs[1].entry)} x ${fmt(basket.legs[1].size)}, deposit ${fmt(basket.deposit)}, vault +${fmt(delta(res, VAULT))}`;
}

async function openBasket(phase, wallet, spec, { id, extra = null, expect = "ok", override = {}, step = null } = {}) {
  const [a, b] = spec.pair;
  const [marginA, marginB] = spec.margins;
  const label = step ?? `open ${a}/${b} ${spec.dir} ${fmt(marginA + marginB)} USDC (${spec.splitLabel ?? `${fmt(marginA)}/${fmt(marginB)}`}) id ${id}`;
  return guarded({ phase, step: label, wallet: wallet.name, expect }, async () => {
    const handle = { owner: wallet, id: BigInt(id), address: basketPda(wallet.pk, id), dir: spec.dir, syms: [a, b] };
    const pre = await snapshot({ wallets: [wallet], baskets: [handle], syms: [a, b] });
    const instructions = [await ix.open(wallet.pk, id, spec.dir, a, b, marginA, marginB, override)];
    if (extra) instructions.push(...(await extra(handle, pre)));
    const res = await sendTx([wallet.kp], instructions);
    const checks = new Checks();
    let note = "";
    if (res.ok && expect === "ok") {
      const post = await snapshot({ wallets: [wallet], baskets: [handle], syms: [a, b] });
      const basket = post.basket.get(b58(handle.address));
      checks.ok("basket PDA did not exist before", pre.basket.get(b58(handle.address)) === null);
      if (!checks.ok("basket account exists", basket)) {
        record({ phase, step: label, wallet: wallet.name, expect, res, checks });
        return null;
      }
      const deposit = marginA + marginB;
      const lev = BigInt(CFG.leverage);
      checks.eq("owner", basket.owner, b58(wallet.pk));
      checks.eq("id", basket.id, id);
      checks.eq("direction", basket.dir, spec.dir);
      checks.eq("status", basket.status, "open");
      checks.eq("leverage", basket.leverage, CFG.leverage);
      checks.eq("deposit", basket.deposit, deposit);
      checks.eq("collateral = deposit", basket.collateral, deposit);
      checks.ok("opened_at near now", Math.abs(basket.openedAt - Date.now() / 1000) < 180, basket.openedAt);
      const opened = res.events.find((event) => event.name === "basketOpened");
      checks.ok("BasketOpened event", opened);
      [marginA, marginB].forEach((margin, i) => {
        const leg = basket.legs[i];
        const symbol = spec.pair[i];
        checks.eq(`leg${i} market`, leg.market, b58(M[symbol].address));
        checks.eq(`leg${i} margin`, leg.margin, margin);
        checks.eq(`leg${i} size = margin*lev*1e6/entry`, leg.size, sizeFor(margin * lev, leg.entry));
        checks.eq(`leg${i} open`, leg.isOpen, true);
        if (!extra) {
          checks.eq(`leg${i} tp unset`, leg.tp, 0n);
          checks.eq(`leg${i} sl unset`, leg.sl, 0n);
        }
        if (opened) {
          checks.eq(`event entry${i}`, big(opened.data.entryPrices[i]), leg.entry);
          checks.eq(`event size${i}`, big(opened.data.sizes[i]), leg.size);
        }
        const seen = pre.price.get(symbol).price;
        checks.ok(`leg${i} entry within 1% of price read before send`, seen && bpsDiff(leg.entry, seen) <= 100, `${bpsDiff(leg.entry, seen ?? 1n)} bps`);
        const oiField = spec.dir === "long" ? "oiLong" : "oiShort";
        const oiDelta = post.market.get(symbol)[oiField] - pre.market.get(symbol)[oiField];
        if (oiDelta !== margin * lev) {
          note += ` [info: ${symbol} ${oiField} moved ${fmt(oiDelta)} vs expected ${fmt(margin * lev)}, other traders active?]`;
        }
      });
      if (!extra) {
        checks.eq("basket tp_pnl unset", basket.tpPnl, 0n);
        checks.eq("basket sl_pnl unset", basket.slPnl, 0n);
      }
      if (opened) checks.eq("event deposit", big(opened.data.deposit), deposit);
      checks.eq("owner USDC -deposit (tx meta)", delta(res, wallet.ata), -deposit);
      checks.eq("vault +deposit (tx meta)", delta(res, VAULT), deposit);
      checks.eq("owner USDC -deposit (reads)", post.usdc.get(wallet.name) - pre.usdc.get(wallet.name), -deposit);
      handle.state = basket;
      handle.openSig = res.sig;
      note = openNote(handle, basket, res) + note;
    }
    record({ phase, step: label, wallet: wallet.name, expect, res, checks, note });
    return res.ok ? handle : null;
  });
}

async function setTriggers(phase, signer, handle, entries, { expect = "ok", step } = {}) {
  return guarded({ phase, step, wallet: signer.name, expect }, async () => {
    const instructions = [];
    for (const entry of entries) {
      instructions.push(await ix.manage("setTpSl", [entry.target, bn(entry.tp), bn(entry.sl)], signer.pk, handle));
    }
    const res = await sendTx([signer.kp], instructions);
    const checks = new Checks();
    let note = "";
    if (res.ok && expect === "ok") {
      const post = await snapshot({ baskets: [handle] });
      const basket = post.basket.get(b58(handle.address));
      for (const entry of entries) {
        if (entry.target === BASKET_TARGET) {
          checks.eq("basket tp_pnl", basket.tpPnl, entry.tp);
          checks.eq("basket sl_pnl", basket.slPnl, entry.sl);
        } else {
          checks.eq(`leg${entry.target} tp_price`, basket.legs[entry.target].tp, entry.tp);
          checks.eq(`leg${entry.target} sl_price`, basket.legs[entry.target].sl, entry.sl);
        }
      }
      checks.eq("no USDC moved", res.deltas.size === 0 || [...res.deltas.values()].every((v) => v === 0n), true);
      handle.state = basket;
      note = entries
        .map((entry) =>
          entry.target === BASKET_TARGET
            ? `basket tp_pnl ${fmt(entry.tp)} sl_pnl ${fmt(entry.sl)}`
            : `leg${entry.target} (${handle.syms[entry.target]}) entry ${fmt(basket.legs[entry.target].entry)} tp ${fmt(entry.tp)} sl ${fmt(entry.sl)}`,
        )
        .join(", ");
    }
    record({ phase, step, wallet: signer.name, expect, res, checks, note });
    return res;
  });
}

function verifyLegCloses(checks, res, before, legBps, reasons, seenPrices) {
  const closes = res.events.filter((event) => event.name === "legClosed");
  const expectedLegs = Object.keys(legBps).map(Number).sort();
  checks.eq("LegClosed legs", closes.map((event) => Number(event.data.leg)).sort().join(","), expectedLegs.join(","));
  let collateral = before.collateral;
  let expectedFromReads = before.collateral;
  const notes = [];
  for (const event of closes) {
    const i = Number(event.data.leg);
    const leg = before.legs[i];
    const bps = BigInt(legBps[i] ?? 10_000);
    const part = bps === BPS ? leg.size : (leg.size * bps) / BPS;
    const price = big(event.data.price);
    const pnl = legPnl(before.dir, part, leg.entry, price);
    const reason = variant(event.data.reason);
    checks.eq(`leg${i} size closed`, big(event.data.sizeClosed), part);
    checks.eq(`leg${i} pnl = (price - entry) * size`, big(event.data.pnl), pnl);
    checks.ok(`leg${i} reason in [${reasons.join(",")}]`, reasons.includes(reason), reason);
    const seen = seenPrices?.[i];
    if (seen) {
      checks.ok(`leg${i} exit within 1% of price read before send`, bpsDiff(price, seen) <= 100, `${bpsDiff(price, seen)} bps`);
      expectedFromReads += legPnl(before.dir, part, leg.entry, seen);
    }
    collateral += pnl;
    notes.push(`leg${i} ${reason} ${fmt(part)} @ ${fmt(price)} pnl ${fmt(pnl)}${seen ? ` (read ${fmt(seen)}, ${bpsDiff(price, seen)} bps away)` : ""}`);
  }
  return { collateral, expectedFromReads, closes, notes };
}

function verifySettle(checks, res, collateral, ownerAta, keeperAta = null) {
  const settled = res.events.find((event) => event.name === "basketSettled");
  if (!checks.ok("BasketSettled event", settled)) return null;
  const equity = big(settled.data.equity);
  const payout = big(settled.data.payout);
  checks.eq("settled status", variant(settled.data.status), "closed");
  checks.eq("equity = collateral + realized pnl", equity, collateral);
  checks.eq("payout = max(equity, 0)", payout, maxBig(equity, 0n));
  checks.eq("liquidator reward 0", big(settled.data.liquidatorReward), 0n);
  checks.eq("owner USDC +payout (tx meta)", delta(res, ownerAta), payout);
  checks.eq("vault -payout (tx meta)", delta(res, VAULT), -payout);
  if (keeperAta) checks.eq("keeper USDC unchanged (tx meta)", delta(res, keeperAta), 0n);
  return { equity, payout };
}

function verifyClosedState(checks, basket) {
  checks.eq("status closed", basket.status, "closed");
  checks.eq("collateral zeroed", basket.collateral, 0n);
  checks.eq("no open legs", basket.legs.filter((leg) => leg.isOpen).length, 0);
}

async function partialClose(phase, signer, handle, legIndex, bps, { expect = "ok", step } = {}) {
  const label = step ?? `partial_close leg${legIndex} (${handle.syms[legIndex] ?? "?"}) ${bps} bps`;
  return guarded({ phase, step: label, wallet: signer.name, expect }, async () => {
    const pre = await snapshot({ wallets: [signer], baskets: [handle], syms: handle.syms });
    const before = pre.basket.get(b58(handle.address));
    const res = await sendTx([signer.kp], [await ix.manage("partialClose", [legIndex, bps], signer.pk, handle)]);
    const checks = new Checks();
    let note = "";
    if (res.ok && expect === "ok") {
      const post = await snapshot({ wallets: [signer], baskets: [handle], syms: handle.syms });
      const after = post.basket.get(b58(handle.address));
      const seen = handle.syms.map((symbol) => pre.price.get(symbol).price);
      const { collateral, notes } = verifyLegCloses(checks, res, before, { [legIndex]: bps }, ["user"], seen);
      const leg = before.legs[legIndex];
      const full = bps === 10_000;
      const part = full ? leg.size : (leg.size * BigInt(bps)) / BPS;
      const marginPart = full ? leg.margin : (leg.margin * BigInt(bps)) / BPS;
      const legStillOpen = !(full || leg.size - part === 0n);
      const otherOpen = before.legs.some((other, i) => i !== legIndex && other.isOpen);
      if (legStillOpen || otherOpen) {
        checks.eq("status still open", after.status, "open");
        checks.eq(`leg${legIndex} size after`, after.legs[legIndex].size, leg.size - part);
        checks.eq(`leg${legIndex} margin after`, after.legs[legIndex].margin, leg.margin - marginPart);
        checks.eq(`leg${legIndex} open flag`, after.legs[legIndex].isOpen, legStillOpen);
        checks.eq("collateral += realized pnl", after.collateral, collateral);
        checks.eq("no USDC paid (tx meta)", delta(res, signer.ata), 0n);
        checks.eq("vault unchanged (tx meta)", delta(res, VAULT), 0n);
        if (!legStillOpen) {
          checks.eq(`leg${legIndex} tp cleared`, after.legs[legIndex].tp, 0n);
          checks.eq(`leg${legIndex} sl cleared`, after.legs[legIndex].sl, 0n);
        }
        note = `${notes.join("; ")}; collateral ${fmt(before.collateral)} -> ${fmt(after.collateral)}`;
      } else {
        const settled = verifySettle(checks, res, collateral, signer.ata);
        verifyClosedState(checks, after);
        if (settled) {
          checks.eq("owner USDC +payout (reads)", post.usdc.get(signer.name) - pre.usdc.get(signer.name), settled.payout);
          note = `${notes.join("; ")}; last leg closed so basket settled: equity ${fmt(settled.equity)}, payout ${fmt(settled.payout)} (deposit ${fmt(before.deposit)}, net ${fmt(settled.payout - before.deposit)})`;
        }
      }
      handle.state = after;
    }
    record({ phase, step: label, wallet: signer.name, expect, res, checks, note });
    return res;
  });
}

async function closeBasket(phase, signer, handle, { expect = "ok", step = "close_basket", override = {} } = {}) {
  return guarded({ phase, step, wallet: signer.name, expect }, async () => {
    const pre = await snapshot({ wallets: [signer], baskets: [handle], syms: handle.syms });
    const before = pre.basket.get(b58(handle.address));
    const res = await sendTx([signer.kp], [await ix.manage("closeBasket", [], signer.pk, handle, override)]);
    const checks = new Checks();
    let note = "";
    if (res.ok && expect === "ok") {
      const post = await snapshot({ wallets: [signer], baskets: [handle], syms: handle.syms });
      const after = post.basket.get(b58(handle.address));
      const seen = handle.syms.map((symbol) => pre.price.get(symbol).price);
      const openLegs = Object.fromEntries(before.legs.flatMap((leg, i) => (leg.isOpen ? [[i, 10_000]] : [])));
      const { collateral, expectedFromReads, notes } = verifyLegCloses(checks, res, before, openLegs, ["user"], seen);
      const settled = verifySettle(checks, res, collateral, signer.ata);
      verifyClosedState(checks, after);
      if (settled) {
        checks.eq("owner USDC +payout (reads)", post.usdc.get(signer.name) - pre.usdc.get(signer.name), settled.payout);
        const expectedPayout = maxBig(expectedFromReads, 0n);
        note = `${notes.join("; ")}; payout ${fmt(settled.payout)} vs ${fmt(expectedPayout)} expected from prices read just before (diff ${fmt(settled.payout - expectedPayout)}); deposit ${fmt(before.deposit)}, net pnl ${fmt(settled.payout - before.deposit)}`;
      }
      handle.state = after;
      handle.closed = true;
    }
    record({ phase, step, wallet: signer.name, expect, res, checks, note });
    return res;
  });
}

async function keeperCall(phase, keeper, handle, method, { expect = "ok", step = method, override = {}, reasons = null } = {}) {
  return guarded({ phase, step, wallet: keeper.name, expect }, async () => {
    const owner = handle.owner;
    const pre = await snapshot({ wallets: [owner, keeper], baskets: [handle], syms: handle.syms });
    const before = pre.basket.get(b58(handle.address));
    const res = await sendTx([keeper.kp], [await ix.keeper(method, keeper.pk, handle, override)]);
    const checks = new Checks();
    let note = "";
    if (res.ok && expect === "ok" && method === "executeTrigger") {
      const post = await snapshot({ wallets: [owner, keeper], baskets: [handle], syms: handle.syms });
      const after = post.basket.get(b58(handle.address));
      const seen = handle.syms.map((symbol) => pre.price.get(symbol).price);
      const closes = res.events.filter((event) => event.name === "legClosed");
      const legBps = Object.fromEntries(closes.map((event) => [Number(event.data.leg), 10_000]));
      const { collateral, notes } = verifyLegCloses(checks, res, before, legBps, reasons, seen);
      checks.ok("at least one leg closed", closes.length > 0, closes.length);
      for (const event of closes) {
        const i = Number(event.data.leg);
        const reason = variant(event.data.reason);
        const price = big(event.data.price);
        const leg = before.legs[i];
        if (reason === "takeProfit") {
          checks.ok(`leg${i} price crossed tp`, before.dir === "long" ? price >= leg.tp : price <= leg.tp, `${fmt(price)} vs tp ${fmt(leg.tp)}`);
        } else if (reason === "stopLoss") {
          checks.ok(`leg${i} price crossed sl`, before.dir === "long" ? price <= leg.sl : price >= leg.sl, `${fmt(price)} vs sl ${fmt(leg.sl)}`);
        }
      }
      const basketLevel = closes.some((event) => variant(event.data.reason).startsWith("basket"));
      if (basketLevel) {
        const pnl = collateral - before.deposit;
        const reason = variant(closes[0].data.reason);
        if (reason === "basketTakeProfit") checks.ok("basket pnl >= tp_pnl", pnl >= before.tpPnl, `${fmt(pnl)} vs ${fmt(before.tpPnl)}`);
        else checks.ok("basket pnl <= -sl_pnl", pnl <= -before.slPnl, `${fmt(pnl)} vs -${fmt(before.slPnl)}`);
        note = `basket pnl at execution ${fmt(pnl)} (tp ${fmt(before.tpPnl)}, sl ${fmt(before.slPnl)}); `;
      }
      if (after.legs.some((leg) => leg.isOpen)) {
        checks.eq("basket still open", after.status, "open");
        checks.eq("collateral += realized pnl", after.collateral, collateral);
        checks.eq("no USDC paid (tx meta)", delta(res, owner.ata), 0n);
        checks.eq("vault unchanged (tx meta)", delta(res, VAULT), 0n);
        checks.eq("keeper USDC unchanged (tx meta)", delta(res, keeper.ata), 0n);
        note += `${notes.join("; ")}; basket stays open, collateral ${fmt(before.collateral)} -> ${fmt(after.collateral)}`;
      } else {
        const settled = verifySettle(checks, res, collateral, owner.ata, keeper.ata);
        verifyClosedState(checks, after);
        if (settled) {
          checks.eq("owner USDC +payout (reads)", post.usdc.get(owner.name) - pre.usdc.get(owner.name), settled.payout);
          checks.eq("keeper USDC unchanged (reads)", post.usdc.get(keeper.name) - pre.usdc.get(keeper.name), 0n);
          note += `${notes.join("; ")}; settled to owner ${owner.name}: payout ${fmt(settled.payout)} (deposit ${fmt(before.deposit)}, net ${fmt(settled.payout - before.deposit)}), keeper paid nothing but the fee`;
          handle.closed = true;
        }
      }
      handle.state = after;
    }
    record({ phase, step, wallet: keeper.name, expect, res, checks, note });
    return res;
  });
}

function farTriggers(handle) {
  const basket = handle.state;
  const legs = basket.legs.map((leg, target) => {
    const up = (leg.entry * 125n) / 100n;
    const down = (leg.entry * 80n) / 100n;
    return handle.dir === "long" ? { target, tp: up, sl: down } : { target, tp: down, sl: up };
  });
  const fraction = (basket.deposit * 40n) / 100n;
  return [...legs, { target: BASKET_TARGET, tp: fraction, sl: fraction }];
}

async function invalidTrigger(phase, wallet, handle, kind) {
  const leg = kind.leg;
  const entry = handle.state.legs[leg].entry;
  const tp = kind.tp(entry);
  const sl = kind.sl(entry);
  return setTriggers(phase, wallet, handle, [{ target: leg, tp, sl }], {
    expect: "InvalidTrigger",
    step: `set_tp_sl invalid on ${handle.dir} leg${leg}: ${kind.label} (entry ${fmt(entry)}, tp ${fmt(tp)}, sl ${fmt(sl)})`,
  });
}

async function matrixFlow(owner, keeper, specs, baseId, invalids) {
  const phase = "matrix";
  const handles = [];
  for (let k = 0; k < specs.length; k++) {
    const handle = await openBasket(phase, owner, specs[k], { id: baseId + BigInt(k) });
    if (handle?.state) handles.push(handle);
  }
  for (const handle of handles) {
    await setTriggers(phase, owner, handle, farTriggers(handle), {
      step: `set_tp_sl leg0 + leg1 + basket (target 255) on ${handle.syms.join("/")} ${handle.dir}`,
    });
  }
  for (let k = 0; k < Math.min(invalids.length, handles.length); k++) {
    await invalidTrigger(phase, owner, handles[k], invalids[k]);
  }
  if (handles[0]) {
    await keeperCall(phase, keeper, handles[0], "executeTrigger", {
      expect: "TriggerNotHit",
      step: `execute_trigger by other wallet on ${owner.name}'s ${handles[0].syms.join("/")} basket (triggers far away)`,
    });
    await keeperCall(phase, keeper, handles[0], "liquidate", {
      expect: "NotLiquidatable",
      step: `liquidate by other wallet on ${owner.name}'s healthy ${handles[0].syms.join("/")} basket`,
    });
  }
  for (const handle of handles) await partialClose(phase, owner, handle, 0, 5000);
  for (const handle of [...handles].reverse()) {
    await closeBasket(phase, owner, handle, { step: `close_basket ${handle.syms.join("/")} ${handle.dir}` });
  }
  return handles;
}

function legBand(price, entry, bandBps, side) {
  const hi = maxBig(price, entry);
  const lo = minBig(price, entry);
  const up = hi + maxBig(1n, (hi * BigInt(bandBps)) / BPS);
  const down = lo - maxBig(1n, (lo * BigInt(bandBps)) / BPS);
  return side === "long" ? { tp: up, sl: down } : { tp: down, sl: up };
}

async function pollAndFire(phase, keeper, handle, crossed, describe) {
  const deadline = Date.now() + opts.triggerWait * 1000;
  const started = Date.now();
  let lastLog = 0;
  let raced = 0;
  while (Date.now() < deadline) {
    const snap = await snapshot({ syms: handle.syms });
    const prices = handle.syms.map((symbol) => snap.price.get(symbol));
    if (prices.every((reading) => reading.price) && crossed(prices.map((reading) => reading.price))) {
      const sim = await simulate(keeper.kp, [await ix.keeper("executeTrigger", keeper.pk, handle)]);
      if (!sim.err) {
        const waited = Math.round((Date.now() - started) / 1000);
        log(`  ${handle.owner.name} trigger crossed after ${waited}s (${describe(prices)}); simulation ok, firing from ${keeper.name}`);
        const res = await keeperCall(phase, keeper, handle, "executeTrigger", {
          step: `execute_trigger by ${keeper.name} (permissionless keeper) after the live price crossed (waited ${waited}s)`,
          reasons: ["takeProfit", "stopLoss", "basketTakeProfit", "basketStopLoss"],
        });
        if (res?.ok) return { fired: true, waited: Math.round((Date.now() - started) / 1000), raced };
        if (res?.failure?.name !== "TriggerNotHit") return { fired: false, raced };
        raced++;
      } else {
        raced++;
        log(`  crossed on the client read but simulation says ${sim.failure?.name}; keep polling`);
      }
    }
    if (Date.now() - lastLog > 20_000) {
      log(`  waiting for ${handle.owner.name}'s trigger: ${describe(prices)}`);
      lastLog = Date.now();
    }
    await sleep(2500);
  }
  return { fired: false, raced, timeout: true };
}

async function liveLegTrigger(owner, keeper, id) {
  const phase = "trigger";
  const spec = { pair: ["SOL", "ETH"], dir: "long", margins: splitMargins(1000, [50, 50]), splitLabel: "50/50" };
  const handle = await openBasket(phase, owner, spec, { id });
  if (!handle?.state) return;
  const snap = await snapshot({ syms: handle.syms });
  const price = snap.price.get("SOL").price;
  const entry = handle.state.legs[0].entry;
  const band = legBand(price, entry, opts.bandBps, handle.dir);
  const set = await setTriggers(phase, owner, handle, [{ target: 0, tp: band.tp, sl: band.sl }], {
    step: `set_tp_sl leg0 (SOL) ${opts.bandBps} bps around the live price`,
  });
  if (!set?.ok) {
    await closeBasket(phase, owner, handle, { step: "close_basket (trigger could not be set)" });
    return;
  }
  const leg = handle.state.legs[0];
  const outcome = await pollAndFire(
    phase,
    keeper,
    handle,
    ([solPrice]) => solPrice >= leg.tp || solPrice <= leg.sl,
    ([sol]) => `SOL ${fmt(sol.price)} (age ${sol.age}s), tp ${fmt(leg.tp)}, sl ${fmt(leg.sl)}`,
  );
  if (!outcome.fired) {
    record({
      phase,
      step: "live leg trigger crossed and executed by keeper",
      wallet: keeper.name,
      result: "FAIL",
      error: outcome.timeout ? `SOL did not cross the ${opts.bandBps} bps band within ${opts.triggerWait}s (${outcome.raced} raced attempts)` : "execute_trigger failed, see row above",
    });
  }
  const now = (await snapshot({ baskets: [handle] })).basket.get(b58(handle.address));
  handle.state = now;
  if (now.status === "open" && !now.legs[0].isOpen) {
    await setTriggers(phase, owner, handle, [{ target: 0, tp: entry * 2n, sl: 0n }], {
      expect: "LegNotOpen",
      step: "set_tp_sl on the leg the keeper just closed",
    });
  }
  if (now.status === "open") {
    await closeBasket(phase, owner, handle, { step: "close_basket (remaining ETH leg)" });
  }
}

async function liveBasketTrigger(owner, keeper, id) {
  const phase = "trigger";
  const spec = { pair: ["ETH", "BTC"], dir: "short", margins: splitMargins(1000, [50, 50]), splitLabel: "50/50" };
  const handle = await openBasket(phase, owner, spec, { id });
  if (!handle?.state) return;
  const pnlAt = (prices) =>
    handle.state.legs.reduce((sum, leg, i) => sum + legPnl(handle.dir, leg.size, leg.entry, prices[i]), 0n);
  const snap = await snapshot({ syms: handle.syms });
  const pnl0 = pnlAt(handle.syms.map((symbol) => snap.price.get(symbol).price));
  const band = usdc(opts.basketBand);
  const tp = maxBig(pnl0, 0n) + band;
  const sl = maxBig(-pnl0, 0n) + band;
  const set = await setTriggers(phase, owner, handle, [{ target: BASKET_TARGET, tp, sl }], {
    step: `set_tp_sl basket (target 255) tp_pnl ${fmt(tp)} sl_pnl ${fmt(sl)} around live pnl ${fmt(pnl0)}`,
  });
  if (!set?.ok) {
    await closeBasket(phase, owner, handle, { step: "close_basket (trigger could not be set)" });
    return;
  }
  await keeperCall(phase, keeper, handle, "executeTrigger", {
    expect: ["ConstraintTokenOwner", "ConstraintRaw"],
    step: `execute_trigger with owner_usdc swapped to the keeper's own ATA (payout redirect attempt)`,
    override: { ownerUsdc: keeper.ata },
  });
  const outcome = await pollAndFire(
    phase,
    keeper,
    handle,
    (prices) => {
      const pnl = pnlAt(prices);
      return pnl >= tp || pnl <= -sl;
    },
    (prices) => `pnl ${fmt(pnlAt(prices.map((reading) => reading.price)))} (tp ${fmt(tp)}, sl -${fmt(sl)}), ETH ${fmt(prices[0].price)}, BTC ${fmt(prices[1].price)}`,
  );
  if (!outcome.fired) {
    record({
      phase,
      step: "live basket trigger crossed and executed by keeper",
      wallet: keeper.name,
      result: "FAIL",
      error: outcome.timeout ? `basket pnl did not cross +-${opts.basketBand} USDC within ${opts.triggerWait}s` : "execute_trigger failed, see row above",
    });
    await closeBasket(phase, owner, handle, { step: "close_basket (trigger did not fire)" });
  }
}

async function negativePhase(w1, w2, ids) {
  const phase = "negative";
  await doFaucet(phase, w1, CFG.faucetCap + 1n, "FaucetCapExceeded");
  const flat = (pair, dir, total) => ({ pair, dir, margins: splitMargins(total, [50, 50]) });
  await openBasket(phase, w1, flat(["SOL-D", "ETH-D"], "long", 100), {
    id: ids.next(),
    expect: "StalePrice",
    step: "open on demo markets SOL-D/ETH-D long 100 USDC",
  });
  await openBasket(phase, w2, flat(["SOL", "ETH-D"], "short", 100), {
    id: ids.next(),
    expect: "StalePrice",
    step: "open on mixed SOL (Pyth) + ETH-D (demo) short 100 USDC",
  });
  await openBasket(phase, w1, { pair: ["SOL", "ETH"], dir: "long", margins: [usdc(50), 0n] }, {
    id: ids.next(),
    expect: "ZeroMargin",
    step: "open SOL/ETH with margin_b = 0",
  });
  await openBasket(phase, w2, flat(["BTC", "BTC"], "long", 100), {
    id: ids.next(),
    expect: ["DuplicateMarket", "ConstraintDuplicateMutableAccount"],
    step: "open BTC/BTC (same market twice)",
  });
  await openBasket(phase, w1, flat(["ETH", "SOL"], "long", 100), {
    id: ids.next(),
    expect: ["OracleMismatch"],
    step: "open ETH/SOL with SOL's oracle passed for the ETH leg",
    override: { oracleA: M.SOL.oracle },
  });
}

async function variantsPhase(w1, w2, ids) {
  const phase = "variants";
  const spec = { pair: ["SOL", "BTC"], dir: "long", margins: splitMargins(200, [50, 50]), splitLabel: "50/50" };
  const handle = await openBasket(phase, w1, spec, {
    id: ids.next(),
    step: "open SOL/BTC long 200 USDC + leg and basket TP/SL in the same tx (frontend flow)",
    extra: async (h, pre) => {
      const [solPrice, btcPrice] = [pre.price.get("SOL").price, pre.price.get("BTC").price];
      h.atomic = [
        { target: 0, tp: (solPrice * 130n) / 100n, sl: (solPrice * 70n) / 100n },
        { target: 1, tp: (btcPrice * 130n) / 100n, sl: 0n },
        { target: BASKET_TARGET, tp: usdc(80), sl: usdc(60) },
      ];
      const out = [];
      for (const entry of h.atomic) out.push(await ix.manage("setTpSl", [entry.target, bn(entry.tp), bn(entry.sl)], w1.pk, h));
      return out;
    },
  });
  if (handle?.state) {
    const checks = new Checks();
    for (const entry of handle.atomic) {
      if (entry.target === BASKET_TARGET) {
        checks.eq("basket tp_pnl", handle.state.tpPnl, entry.tp);
        checks.eq("basket sl_pnl", handle.state.slPnl, entry.sl);
      } else {
        checks.eq(`leg${entry.target} tp`, handle.state.legs[entry.target].tp, entry.tp);
        checks.eq(`leg${entry.target} sl`, handle.state.legs[entry.target].sl, entry.sl);
      }
    }
    record({
      phase,
      step: "triggers set in the open tx are stored on the basket",
      wallet: w1.name,
      result: checks.pass ? "PASS" : "FAIL",
      checks,
      note: checks.pass ? `leg0 tp ${fmt(handle.state.legs[0].tp)} sl ${fmt(handle.state.legs[0].sl)}, leg1 tp ${fmt(handle.state.legs[1].tp)}, basket tp ${fmt(handle.state.tpPnl)} sl ${fmt(handle.state.slPnl)}` : checks.failed(),
      error: "",
    });

    await closeBasket(phase, w2, handle, {
      expect: ["ConstraintSeeds", "ConstraintHasOne"],
      step: `close_basket on ${w1.name}'s basket signed by ${w2.name} (not the owner)`,
    });
    await closeBasket(phase, w1, handle, {
      expect: "MarketMismatch",
      step: "close_basket with market_a/market_b swapped",
      override: { marketA: M.BTC.address, oracleA: M.BTC.oracle, marketB: M.SOL.address, oracleB: M.SOL.oracle },
    });
    await closeBasket(phase, w1, handle, {
      expect: "OracleMismatch",
      step: "close_basket with ETH's oracle passed for the SOL leg",
      override: { oracleA: M.ETH.oracle },
    });
    await keeperCall(phase, w2, handle, "executeTrigger", {
      expect: ["ConstraintTokenOwner", "ConstraintRaw"],
      step: "execute_trigger with owner_usdc set to the keeper's ATA",
      override: { ownerUsdc: w2.ata },
    });
    await partialClose(phase, w1, handle, 0, 0, { expect: "InvalidCloseBps", step: "partial_close leg0 0 bps" });
    await partialClose(phase, w1, handle, 0, 10_001, { expect: "InvalidCloseBps", step: "partial_close leg0 10001 bps" });
    await partialClose(phase, w1, handle, 2, 5000, { expect: "InvalidLeg", step: "partial_close leg index 2" });
    await setTriggers(phase, w1, handle, [{ target: 2, tp: 1n, sl: 0n }], { expect: "InvalidLeg", step: "set_tp_sl target 2 (not a leg, not 255)" });
    await partialClose(phase, w1, handle, 1, 10_000, { step: "partial_close leg1 (BTC) 10000 bps (full leg, basket stays open)" });
    await setTriggers(phase, w1, handle, [{ target: 1, tp: handle.state.legs[1].entry * 2n, sl: 0n }], {
      expect: "LegNotOpen",
      step: "set_tp_sl on closed leg1",
    });
    await partialClose(phase, w1, handle, 1, 5000, { expect: "LegNotOpen", step: "partial_close on closed leg1" });
    await keeperCall(phase, w2, handle, "executeTrigger", {
      expect: "TriggerNotHit",
      step: "execute_trigger by other wallet, leg0 tp/sl +-30% away",
    });
    await partialClose(phase, w1, handle, 0, 10_000, { step: "partial_close leg0 (SOL) 10000 bps (last leg, settles basket)" });
    await closeBasket(phase, w1, handle, { expect: "BasketNotOpen", step: "close_basket on the settled basket" });
    await keeperCall(phase, w2, handle, "liquidate", { expect: "BasketNotOpen", step: "liquidate on the settled basket" });
  }

  const dupId = ids.next();
  const dupSpec = { pair: ["ETH", "BTC"], dir: "short", margins: splitMargins(50, [50, 50]), splitLabel: "50/50" };
  const dup = await openBasket(phase, w2, dupSpec, { id: dupId });
  await openBasket(phase, w2, { ...dupSpec, pair: ["SOL", "ETH"] }, {
    id: dupId,
    expect: "AccountAlreadyInUse",
    step: `open again with the same basket id ${dupId} (same wallet)`,
  });
  if (dup?.state) {
    await keeperCall(phase, w1, dup, "executeTrigger", {
      expect: "TriggerNotHit",
      step: "execute_trigger by other wallet on a basket with no triggers",
    });
    await closeBasket(phase, w2, dup, { step: "close_basket ETH/BTC short (no partial close)" });
  }

  await openBasket(phase, w1, { pair: ["SOL", "ETH"], dir: "long", margins: [usdc(1_000_000_000), usdc(1)] }, {
    id: ids.next(),
    expect: "InsufficientFunds",
    step: "open with more margin than the wallet holds",
  });
}

async function cleanup(wallets) {
  const phase = "cleanup";
  const leftovers = [];
  for (const wallet of wallets) {
    const accounts = await connection.getProgramAccounts(PROGRAM_ID, {
      commitment: "confirmed",
      filters: [{ dataSize: BASKET_SIZE }, { memcmp: { offset: 8, bytes: b58(wallet.pk) } }],
    });
    const open = accounts
      .map(({ pubkey, account }) => ({ pubkey, basket: decodeBasket(account.data) }))
      .filter(({ basket }) => basket.status === "open");
    wallet.basketCount = accounts.length;
    if (open.length === 0) {
      record({ phase, step: `no open baskets left (${accounts.length} basket accounts total for this wallet)`, wallet: wallet.name, result: "PASS" });
      continue;
    }
    for (const { pubkey, basket } of open) {
      const handle = {
        owner: wallet,
        id: basket.id,
        address: pubkey,
        dir: basket.dir,
        syms: basket.legs.map((leg) => SYMBOL_BY_MARKET[leg.market]),
      };
      const res = await closeBasket(phase, wallet, handle, { step: `close leftover basket ${b58(pubkey)} (${handle.syms.join("/")})` });
      if (!res?.ok) leftovers.push(`${wallet.name} ${b58(pubkey)} ${handle.syms.join("/")}: ${res?.failure?.text ?? "not closed"}`);
    }
  }
  return leftovers;
}

function idSource(base) {
  let next = base;
  return { next: () => next++ };
}

function printTable(summary) {
  const escape = (text) => String(text ?? "").replace(/\|/g, "/").replace(/\n/g, " ");
  console.log("\n## Results\n");
  console.log("| # | Phase | Wallet | Step | Expect | Result | Transaction | Error / detail |");
  console.log("|---|---|---|---|---|---|---|---|");
  for (const row of rows) {
    const text = [row.error, row.detail].filter(Boolean).join(" ; ");
    console.log(
      `| ${row.n} | ${row.phase} | ${row.wallet} | ${escape(row.step)} | ${escape(row.expect)} | ${row.result} | ${row.sig ? explorer(row.sig) : "-"} | ${escape(text)} |`,
    );
  }
  const tally = rows.reduce((acc, row) => ({ ...acc, [row.result]: (acc[row.result] ?? 0) + 1 }), {});
  console.log(`\nTotals: ${Object.entries(tally).map(([key, value]) => `${key} ${value}`).join(", ")}`);
  console.log(`RPC: ${rpcStats.calls} requests, ${rpcStats.limited} rate limited (429), ${rpcStats.retries} retries`);
  for (const line of summary) console.log(line);
}

async function main() {
  const wallets = [loadWallet("W1", opts.wallets[0]), loadWallet("W2", opts.wallets[1])];
  if (wallets[0].pk.equals(wallets[1].pk)) throw new Error("the two wallets must be different");
  const [w1, w2] = wallets;
  log(`W1 ${b58(w1.pk)} (${opts.wallets[0]})`);
  log(`W2 ${b58(w2.pk)} (${opts.wallets[1]})`);
  await setup(wallets);
  const summary = [];
  const overviews = [await overview("start")];
  const rent = await connection.getMinimumBalanceForRentExemption(BASKET_SIZE);
  if (opts.readOnly) {
    printTable(summary);
    return;
  }

  const base = BigInt(Date.now()) * 1000n;
  const ids = idSource(base + 500n);

  if (!opts.skip.has("faucet")) {
    log("phase faucet: both wallets claim test USDC concurrently");
    await Promise.all(wallets.map((wallet) => doFaucet("faucet", wallet, usdc(opts.faucet))));
  }
  if (!opts.skip.has("negative")) {
    log("phase negative: rejected opens and faucet over cap");
    await negativePhase(w1, w2, ids);
  }
  if (!opts.skip.has("matrix")) {
    log("phase matrix: both wallets open, set TP/SL, partial close and close concurrently, reusing the same basket ids");
    const specs1 = [
      { pair: ["SOL", "ETH"], dir: "long", margins: splitMargins(50, [50, 50]), splitLabel: "50/50" },
      { pair: ["SOL", "BTC"], dir: "short", margins: splitMargins(200, [70, 30]), splitLabel: "70/30" },
      { pair: ["ETH", "BTC"], dir: "long", margins: splitMargins(1000, [30, 70]), splitLabel: "30/70" },
    ];
    const specs2 = [
      { pair: ["SOL", "ETH"], dir: "short", margins: splitMargins(1000, [70, 30]), splitLabel: "70/30" },
      { pair: ["SOL", "BTC"], dir: "long", margins: splitMargins(50, [30, 70]), splitLabel: "30/70" },
      { pair: ["ETH", "BTC"], dir: "short", margins: splitMargins(200, [50, 50]), splitLabel: "50/50" },
    ];
    const invalids1 = [
      { leg: 0, label: "long tp below entry", tp: (e) => e - 1n, sl: () => 0n },
      { leg: 1, label: "short sl below entry", tp: () => 0n, sl: (e) => e - 1n },
    ];
    const invalids2 = [
      { leg: 0, label: "short tp above entry", tp: (e) => e + 1n, sl: () => 0n },
      { leg: 1, label: "long tp equal to entry", tp: (e) => e, sl: () => 0n },
    ];
    const [h1, h2] = await Promise.all([
      matrixFlow(w1, w2, specs1, base, invalids1),
      matrixFlow(w2, w1, specs2, base, invalids2),
    ]);
    const checks = new Checks();
    for (let k = 0; k < Math.min(h1.length, h2.length); k++) {
      checks.eq(`id ${h1[k].id} same on both wallets`, h1[k].id, h2[k].id);
      checks.ok(`id ${h1[k].id} gives different PDAs`, !h1[k].address.equals(h2[k].address), `${b58(h1[k].address)} vs ${b58(h2[k].address)}`);
    }
    record({
      phase: "matrix",
      step: "concurrent wallets used identical basket ids without colliding (PDA is per owner)",
      wallet: "W1+W2",
      result: checks.pass && h1.length === 3 && h2.length === 3 ? "PASS" : "FAIL",
      checks,
      note: h1.map((h, k) => `id ${h.id}: ${b58(h.address)} / ${h2[k] ? b58(h2[k].address) : "?"}`).join(", "),
    });
  }
  if (!opts.skip.has("trigger")) {
    log("phase trigger: live Pyth triggers fired by the other wallet as keeper (concurrent)");
    await Promise.all([liveLegTrigger(w1, w2, ids.next()), liveBasketTrigger(w2, w1, ids.next())]);
  }
  if (!opts.skip.has("variants")) {
    log("phase variants: atomic open + triggers, account substitution attacks, full leg close, duplicate id");
    await variantsPhase(w1, w2, ids);
  }
  let leftovers = [];
  if (!opts.skip.has("cleanup")) {
    log("phase cleanup: close anything still open for these wallets");
    leftovers = await cleanup(wallets);
  }
  overviews.push(await overview("end"));

  for (const wallet of wallets) {
    wallet.solEnd = await connection.getBalance(wallet.pk, "confirmed");
    const fee = fees.get(b58(wallet.pk)) ?? 0;
    summary.push(
      `${wallet.name} ${b58(wallet.pk)}: SOL ${(wallet.solStart / 1e9).toFixed(6)} -> ${(wallet.solEnd / 1e9).toFixed(6)} (fees ${(fee / 1e9).toFixed(6)}, basket rent is ${(rent / 1e9).toFixed(6)} SOL each and is never refunded; ${wallet.basketCount ?? "?"} basket accounts now owned)`,
    );
  }
  summary.push(`Leftover open baskets: ${leftovers.length ? leftovers.join("; ") : "none"}`);
  for (const view of overviews) {
    summary.push(
      `Protocol ${view.tag}: ${view.baskets} baskets (open ${view.counts.open}, closed ${view.counts.closed}, liquidated ${view.counts.liquidated}), vault ${view.vault} USDC, owed to open baskets now ${view.owedIfAllClosedNow} USDC, underwater open baskets ${view.underwaterOpenBaskets}`,
    );
    for (const line of view.oi) summary.push(`  ${view.tag} ${line}`);
  }
  printTable(summary);
  if (opts.out) {
    writeFileSync(
      opts.out,
      JSON.stringify({ rows, summary, overviews, rpc: rpcStats }, (key, value) => (typeof value === "bigint" ? value.toString() : value), 2),
    );
    log(`results written to ${opts.out}`);
  }
  if (rows.some((row) => row.result === "FAIL")) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  if (rows.length) printTable([]);
  process.exit(1);
});
