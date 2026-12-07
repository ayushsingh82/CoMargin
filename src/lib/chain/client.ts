import { BN, EventParser, Program, type Provider } from "@coral-xyz/anchor";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import {
  Connection,
  PublicKey,
  SystemProgram,
  Transaction,
  type TransactionInstruction,
  type VersionedTransactionResponse,
} from "@solana/web3.js";
import { Buffer } from "buffer";
import { basketFromChain, configFromChain, marketFromChain } from "../basket/fromChain";
import type { Basket as BasketIdl } from "../basket/idl/basket";
import idlJson from "../basket/idl/basket.json";
import type { Basket as ChainBasket, Direction, Market, ProtocolConfig } from "../basket/types";
import type { Candle } from "../market/feeds";
import {
  BASKET_TARGET,
  CONFIG,
  MARKETS,
  MARKET_BY_ADDRESS,
  MAX_PRICE_AGE,
  PROGRAM_ID,
  RPC_URL,
  USDC_MINT,
  VAULT,
  isMirroredMarket,
  type MarketRef,
} from "./deployment";

const idl = idlJson as unknown as BasketIdl;
const encoder = new TextEncoder();

export type BasketClient = Program<BasketIdl>;

export function createClient(connection: Connection): BasketClient {
  return new Program<BasketIdl>(idl, { connection } as Provider);
}

let reads: Connection | null = null;
export const readConnection = () =>
  (reads ??= new Connection(RPC_URL, { commitment: "confirmed", disableRetryOnRateLimit: true }));

let shared: BasketClient | null = null;
export const readClient = () => (shared ??= createClient(readConnection()));
const coder = () => readClient().coder;

const bn = (value: bigint | number) => new BN(value.toString());

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const RATE_LIMITED = /\b429\b|too many requests/i;
const TRANSIENT =
  /\b429\b|too many requests|\b50[0234]\b|failed to fetch|fetch failed|networkerror|network request failed|load failed|timed? ?out|socket hang up|econnreset|node is (behind|unhealthy)/i;

export const isRateLimited = (error: unknown) => RATE_LIMITED.test(String(error));
export const isTransient = (error: unknown) => TRANSIENT.test(String(error));

export type Patience = {
  attempts?: number;
  retry?: (error: unknown) => boolean;
  onRetry?: (attempt: number, error: unknown) => void;
  alive?: () => boolean;
  maxDelay?: number;
};

export async function patient<T>(task: () => Promise<T>, options: Patience = {}): Promise<T> {
  const { attempts = 4, retry = isRateLimited, onRetry, alive = () => true, maxDelay = 8_000 } = options;
  for (let attempt = 0; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= attempts || !alive() || !retry(error)) throw error;
      onRetry?.(attempt, error);
      await pause(Math.min(maxDelay, 1_000 * 2 ** attempt));
      if (!alive()) throw error;
    }
  }
}

let queue: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(() => patient(task));
  queue = run.catch(() => {}).then(() => pause(200));
  return run;
}

const TX_OPTIONS = { commitment: "confirmed", maxSupportedTransactionVersion: 0 } as const;
const TX_WINDOW_MS = 10_000;
const TX_PER_WINDOW = 8;
const txStarts: number[] = [];

async function getTransaction(signature: string, limit = TX_PER_WINDOW) {
  for (;;) {
    const now = Date.now();
    while (txStarts.length > 0 && now - txStarts[0] >= TX_WINDOW_MS) txStarts.shift();
    if (txStarts.length < limit) break;
    await pause(TX_WINDOW_MS - (now - txStarts[0]) + 50);
  }
  txStarts.push(Date.now());
  return readConnection().getTransaction(signature, TX_OPTIONS);
}

const fetchTransaction = (signature: string) => serial(() => getTransaction(signature));

const view = (data: Uint8Array) => new DataView(data.buffer, data.byteOffset, data.byteLength);

export const BASKET_ACCOUNT_SIZE = 238;

export function basketAddress(owner: PublicKey, id: bigint) {
  const seed = new Uint8Array(8);
  view(seed).setBigUint64(0, id, true);
  return PublicKey.findProgramAddressSync([encoder.encode("basket"), owner.toBytes(), seed], PROGRAM_ID)[0];
}

export const usdcAccount = (owner: PublicKey) => getAssociatedTokenAddressSync(USDC_MINT, owner);

export function marketOf(address: string): MarketRef {
  const market = MARKET_BY_ADDRESS[address];
  if (!market) throw new Error(`Unknown market ${address}`);
  return market;
}

export type BasketRef = { address: PublicKey; markets: [MarketRef, MarketRef] };

export const basketRef = (basket: Pick<ChainBasket, "address" | "legs">): BasketRef => ({
  address: new PublicKey(basket.address),
  markets: [marketOf(basket.legs[0].market), marketOf(basket.legs[1].market)],
});

export type TriggerPair = { tp: bigint; sl: bigint };

function manageAccounts(owner: PublicKey, basket: BasketRef) {
  const [a, b] = basket.markets;
  return {
    owner,
    config: CONFIG,
    basket: basket.address,
    marketA: a.address,
    oracleA: a.oracle,
    marketB: b.address,
    oracleB: b.oracle,
    vault: VAULT,
    ownerUsdc: usdcAccount(owner),
    tokenProgram: TOKEN_PROGRAM_ID,
  };
}

export function faucetInstruction(client: BasketClient, user: PublicKey, amount: bigint) {
  return client.methods
    .faucet(bn(amount))
    .accountsStrict({
      user,
      config: CONFIG,
      usdcMint: USDC_MINT,
      userUsdc: usdcAccount(user),
      tokenProgram: TOKEN_PROGRAM_ID,
      associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

export function setTpSlInstruction(
  client: BasketClient,
  owner: PublicKey,
  basket: BasketRef,
  target: number,
  pair: TriggerPair,
) {
  return client.methods
    .setTpSl(target, bn(pair.tp), bn(pair.sl))
    .accountsStrict(manageAccounts(owner, basket))
    .instruction();
}

export function partialCloseInstruction(
  client: BasketClient,
  owner: PublicKey,
  basket: BasketRef,
  legIndex: number,
  bps: number,
) {
  return client.methods
    .partialClose(legIndex, bps)
    .accountsStrict(manageAccounts(owner, basket))
    .instruction();
}

export function closeBasketInstruction(client: BasketClient, owner: PublicKey, basket: BasketRef) {
  return client.methods.closeBasket().accountsStrict(manageAccounts(owner, basket)).instruction();
}

export type OpenBasketParams = {
  owner: PublicKey;
  id: bigint;
  direction: Direction;
  markets: [MarketRef, MarketRef];
  margins: [bigint, bigint];
  legTriggers?: [TriggerPair | null, TriggerPair | null];
  basketTriggers?: TriggerPair | null;
};

const hasTrigger = (pair: TriggerPair | null | undefined): pair is TriggerPair =>
  Boolean(pair && (pair.tp > 0n || pair.sl > 0n));

export async function openBasketInstructions(client: BasketClient, params: OpenBasketParams) {
  const address = basketAddress(params.owner, params.id);
  const [a, b] = params.markets;
  const ref: BasketRef = { address, markets: params.markets };
  const instructions: TransactionInstruction[] = [
    await client.methods
      .openBasket(
        bn(params.id),
        params.direction === "long" ? { long: {} } : { short: {} },
        bn(params.margins[0]),
        bn(params.margins[1]),
      )
      .accountsStrict({
        owner: params.owner,
        config: CONFIG,
        basket: address,
        marketA: a.address,
        oracleA: a.oracle,
        marketB: b.address,
        oracleB: b.oracle,
        vault: VAULT,
        ownerUsdc: usdcAccount(params.owner),
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .instruction(),
  ];
  for (const [index, pair] of (params.legTriggers ?? [null, null]).entries()) {
    if (hasTrigger(pair)) instructions.push(await setTpSlInstruction(client, params.owner, ref, index, pair));
  }
  if (hasTrigger(params.basketTriggers)) {
    instructions.push(await setTpSlInstruction(client, params.owner, ref, BASKET_TARGET, params.basketTriggers));
  }
  return { address, instructions };
}

export async function fetchConfig(client: BasketClient): Promise<ProtocolConfig> {
  return configFromChain(await client.account.config.fetch(CONFIG));
}

export async function fetchMarkets(client: BasketClient): Promise<Market[]> {
  const accounts = await client.account.market.fetchMultiple(MARKETS.map((market) => market.address));
  return accounts.flatMap((account, index) => (account ? [marketFromChain(MARKETS[index].address, account)] : []));
}

export async function fetchBaskets(client: BasketClient, owner: PublicKey): Promise<ChainBasket[]> {
  const rows = await client.account.basket.all([{ memcmp: { offset: 8, bytes: owner.toBase58() } }]);
  return rows.map(({ publicKey, account }) => basketFromChain(publicKey, account));
}

export function decodeBasket(address: PublicKey, data: Uint8Array): ChainBasket {
  return basketFromChain(address, coder().accounts.decode("basket", Buffer.from(data)));
}

export type OracleReading = { price: number; publishTime: number };

export function decodeMockOracle(data: Uint8Array): OracleReading | null {
  if (data.length < 56) return null;
  const fields = view(data);
  return { price: Number(fields.getBigUint64(40, true)) / 1e6, publishTime: Number(fields.getBigInt64(48, true)) };
}

export function decodePythPrice(data: Uint8Array): OracleReading | null {
  if (data.length < 101 || data[40] !== 1) return null;
  const fields = view(data);
  const raw = Number(fields.getBigInt64(73, true));
  const expo = fields.getInt32(89, true);
  return { price: raw * 10 ** expo, publishTime: Number(fields.getBigInt64(93, true)) };
}

export const decodeOracle = (market: MarketRef, data: Uint8Array) =>
  market.oracleKind === "mock" ? decodeMockOracle(data) : decodePythPrice(data);

export const decodeTokenAmount = (data: Uint8Array) => (data.length >= 72 ? view(data).getBigUint64(64, true) : 0n);

export class ChainError extends Error {
  signature?: string;

  constructor(message: string, signature?: string) {
    super(message);
    this.name = "ChainError";
    this.signature = signature;
  }
}

export type StaleMarket = { symbol: string; demo: boolean };

const PROGRAM_ERRORS = new Map<number, { name: string; msg?: string }>(
  idl.errors.map((error) => [error.code, error]),
);

const FRIENDLY: Record<string, string> = {
  StalePrice: "Price feed is updating, try again in a few seconds.",
  BelowMaintenance: "Basket is below maintenance margin and is being liquidated.",
  InvalidTrigger: "TP must be above entry and SL below entry (reversed for shorts).",
  FaucetCapExceeded: "Max 10,000 test USDC per request.",
  VaultInsufficient: "Protocol vault is low, try a smaller trade.",
  BasketNotOpen: "This basket is already closed.",
  LegNotOpen: "This leg is already closed.",
  DuplicateMarket: "Pick two different markets.",
  ZeroMargin: "Each leg needs some margin.",
  NotLiquidatable: "This basket is healthy again.",
  TriggerNotHit: "That trigger has not been reached.",
};

export const NEED_SOL = "Your wallet needs devnet SOL for network fees. Get some free at faucet.solana.com.";

function customCode(error: unknown): number | null {
  if (!error || typeof error !== "object" || !("InstructionError" in error)) return null;
  const [, detail] = (error as { InstructionError: [number, unknown] }).InstructionError;
  if (detail && typeof detail === "object" && "Custom" in detail) {
    return Number((detail as { Custom: number }).Custom);
  }
  return null;
}

export function staleMessage(stale: StaleMarket[]) {
  const limit = MAX_PRICE_AGE >= 120 ? `${Math.round(MAX_PRICE_AGE / 60)} minutes` : `${MAX_PRICE_AGE} seconds`;
  const demo = stale.filter((market) => market.demo).map((market) => market.symbol);
  const mirrored = stale.filter((market) => !market.demo && isMirroredMarket(market.symbol)).map((market) => market.symbol);
  const pyth = stale.filter((market) => !market.demo && !isMirroredMarket(market.symbol)).map((market) => market.symbol);
  const verb = (names: string[]) => `${names.join(" and ")} ${names.length > 1 ? "prices are" : "price is"}`;
  if (pyth.length > 0) {
    return `${verb(pyth)} more than ${limit} old on Pyth devnet. Devnet feeds sometimes pause; pick another market or try again later.`;
  }
  if (mirrored.length > 0) {
    return `${verb(mirrored)} more than ${limit} old. The team's keeper copies these prices from Coinbase onto the chain, so trading pauses until its next update.`;
  }
  if (demo.length > 0) {
    return `${verb(demo)} more than ${limit} old. Demo markets only move when the team pushes a new price, so trading pauses until the next update.`;
  }
  return FRIENDLY.StalePrice;
}

export function explainError(error: unknown, logs: string[], stale: StaleMarket[] = []): string {
  const text = logs.join("\n");
  if (error === "AccountNotFound" || error === "InsufficientFundsForFee") return NEED_SOL;
  if (error && typeof error === "object" && "InsufficientFundsForRent" in error) return NEED_SOL;
  if (text.includes("insufficient lamports")) return NEED_SOL;
  const code = customCode(error);
  if (code == null) return typeof error === "string" ? `Transaction failed: ${error}` : "Transaction failed.";
  const known = PROGRAM_ERRORS.get(code);
  if (known) {
    if (known.name === "StalePrice") return staleMessage(stale);
    return FRIENDLY[known.name] ?? known.msg ?? known.name;
  }
  if (code === 0 && /already in use/i.test(text)) {
    return "A basket with this id already exists on chain. If you just opened one, check Baskets first; otherwise try again, since each attempt picks a new id.";
  }
  if (code === 3012) return "Get test USDC from the faucet first, so your wallet has a USDC account.";
  if (code === 1 && text.includes("insufficient funds")) return "Not enough test USDC in your wallet.";
  return `Program error ${code}.`;
}

export function explainWalletError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/reject|denied|cancel|declin/i.test(message)) return "Cancelled in your wallet.";
  if (/not connected/i.test(message)) return "Connect your wallet first.";
  return message || "The wallet could not send the transaction.";
}

export type SendTransaction = (transaction: Transaction, connection: Connection) => Promise<string>;

export async function simulateInstructions(
  connection: Connection,
  payer: PublicKey,
  instructions: TransactionInstruction[],
) {
  const latest = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: payer,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(...instructions);
  const simulation = await connection.simulateTransaction(transaction);
  return { transaction, latest, simulation: simulation.value };
}

export async function sendInstructions(
  connection: Connection,
  payer: PublicKey,
  instructions: TransactionInstruction[],
  send: SendTransaction,
  stale: () => StaleMarket[] = () => [],
): Promise<string> {
  const { transaction, latest, simulation } = await simulateInstructions(connection, payer, instructions);
  if (simulation.err) throw new ChainError(explainError(simulation.err, simulation.logs ?? [], stale()));
  let signature: string;
  try {
    signature = await send(transaction, connection);
  } catch (error) {
    throw new ChainError(explainWalletError(error));
  }
  const result = await connection.confirmTransaction(
    { signature, blockhash: latest.blockhash, lastValidBlockHeight: latest.lastValidBlockHeight },
    "confirmed",
  );
  if (result.value.err) throw new ChainError(explainError(result.value.err, [], stale()), signature);
  return signature;
}

export type CloseReason =
  | "user"
  | "takeProfit"
  | "stopLoss"
  | "basketTakeProfit"
  | "basketStopLoss"
  | "liquidation";

export type ChainEvent =
  | { kind: "opened" }
  | { kind: "legClosed"; leg: number; price: bigint; pnl: bigint; reason: CloseReason }
  | { kind: "settled"; status: "closed" | "liquidated"; equity: bigint; payout: bigint; reward: bigint };

export type BasketActivity = { signature: string; at: number; events: ChainEvent[] };

const big = (value: unknown) => BigInt(String(value));
const variant = (value: unknown) => Object.keys(value as object)[0];

function toEvent(name: string, data: Record<string, unknown>): ChainEvent | null {
  if (name === "basketOpened") return { kind: "opened" };
  if (name === "legClosed") {
    return {
      kind: "legClosed",
      leg: Number(data.leg),
      price: big(data.price),
      pnl: big(data.pnl),
      reason: variant(data.reason) as CloseReason,
    };
  }
  if (name === "basketSettled") {
    return {
      kind: "settled",
      status: variant(data.status) === "liquidated" ? "liquidated" : "closed",
      equity: big(data.equity),
      payout: big(data.payout),
      reward: big(data.liquidatorReward),
    };
  }
  return null;
}

function eventsOf(logs: string[]): ChainEvent[] {
  const events: ChainEvent[] = [];
  for (const event of new EventParser(PROGRAM_ID, coder()).parseLogs(logs)) {
    const parsed = toEvent(event.name, event.data as Record<string, unknown>);
    if (parsed) events.push(parsed);
  }
  return events;
}

export async function fetchActivity(signature: string, attempts = 4): Promise<BasketActivity | null> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const transaction = await fetchTransaction(signature);
    if (transaction) {
      return {
        signature,
        at: (transaction.blockTime ?? Math.floor(Date.now() / 1000)) * 1000,
        events: eventsOf(transaction.meta?.logMessages ?? []),
      };
    }
    await pause(1_500);
  }
  return null;
}

export async function fetchBasketActivity(
  basket: PublicKey,
  done: (entry: BasketActivity) => boolean,
  limit = 4,
): Promise<BasketActivity[]> {
  const signatures = (
    await serial(() => readConnection().getSignaturesForAddress(basket, { limit }, "confirmed"))
  ).filter((entry) => !entry.err);
  const activity: BasketActivity[] = [];
  for (const entry of signatures) {
    const transaction = await fetchTransaction(entry.signature);
    const item = {
      signature: entry.signature,
      at: (entry.blockTime ?? transaction?.blockTime ?? 0) * 1000,
      events: eventsOf(transaction?.meta?.logMessages ?? []),
    };
    activity.push(item);
    if (done(item)) break;
  }
  return activity;
}

export const hasSettlement = (entry: BasketActivity) => entry.events.some((event) => event.kind === "settled");
export const hasLegClose = (entry: BasketActivity) => entry.events.some((event) => event.kind === "legClosed");

export type Settlement = {
  status: "closed" | "liquidated";
  equity: bigint;
  payout: bigint;
  reward: bigint;
  reason: CloseReason | null;
  at: number;
  signature: string;
};

export function settlementOf(activity: BasketActivity[]): Settlement | null {
  for (const entry of activity) {
    const settled = entry.events.find((event) => event.kind === "settled");
    if (settled?.kind !== "settled") continue;
    const closed = entry.events.find((event) => event.kind === "legClosed");
    return {
      status: settled.status,
      equity: settled.equity,
      payout: settled.payout,
      reward: settled.reward,
      reason: closed?.kind === "legClosed" ? closed.reason : null,
      at: entry.at,
      signature: entry.signature,
    };
  }
  return null;
}

const discriminator = (name: string) =>
  Uint8Array.from(idl.instructions.find((instruction) => instruction.name === name)?.discriminator ?? []);

const SET_MOCK_PRICE = discriminator("set_mock_price");
const ADD_MOCK_MARKET = discriminator("add_mock_market");

const startsWith = (data: Uint8Array, prefix: Uint8Array) =>
  prefix.length > 0 && data.length >= prefix.length && prefix.every((byte, index) => data[index] === byte);

function mockPriceFrom(data: Uint8Array): bigint | null {
  if (startsWith(data, SET_MOCK_PRICE) && data.length >= 16) return view(data).getBigUint64(8, true);
  if (startsWith(data, ADD_MOCK_MARKET) && data.length >= 12) {
    const offset = 12 + view(data).getUint32(8, true);
    if (data.length >= offset + 8) return view(data).getBigUint64(offset, true);
  }
  return null;
}

export type PricePoint = { time: number; price: number };

const HISTORY_KEY = "basket-mock-history-v2";
const LEGACY_HISTORY_KEY = "basket-mock-history-v1";
const HISTORY_POINTS = 120;
const HISTORY_SIGNATURES = 25;
const HISTORY_FETCHES = 6;
const HISTORY_GAP_MS = 500;
const HISTORY_TX_PER_WINDOW = 5;
const HISTORY_RETRY_MS = 30_000;

type StoredHistory = Record<string, [number, number[]]>;

function readHistories(): Record<string, StoredHistory> {
  try {
    localStorage.removeItem(LEGACY_HISTORY_KEY);
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "{}") as Record<string, StoredHistory>;
  } catch {
    return {};
  }
}

function writeHistory(oracle: string, value: StoredHistory) {
  const newest = Object.entries(value)
    .sort(([, left], [, right]) => right[0] - left[0])
    .slice(0, HISTORY_POINTS);
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify({ ...readHistories(), [oracle]: Object.fromEntries(newest) }));
  } catch {}
}

const historyPoints = (stored: StoredHistory): PricePoint[] =>
  Object.values(stored)
    .flatMap(([time, prices]) => prices.map((price) => ({ time, price })))
    .sort((left, right) => left.time - right.time)
    .slice(-HISTORY_POINTS);

const histories = new Map<string, Promise<PricePoint[]>>();

export function fetchMockHistory(oracle: PublicKey): Promise<PricePoint[]> {
  const key = oracle.toBase58();
  let points = histories.get(key);
  if (!points) {
    points = loadMockHistory(key, oracle);
    histories.set(key, points);
    points.catch(() => setTimeout(() => histories.delete(key), HISTORY_RETRY_MS));
  }
  return points.then((items) => [...items]);
}

function mockPoints(oracle: PublicKey, transaction: VersionedTransactionResponse | null, time: number) {
  const points: PricePoint[] = [];
  if (!transaction) return points;
  const message = transaction.transaction.message;
  const keys = message.staticAccountKeys;
  for (const instruction of message.compiledInstructions) {
    if (!keys[instruction.programIdIndex]?.equals(PROGRAM_ID)) continue;
    if (!instruction.accountKeyIndexes.some((keyIndex) => keys[keyIndex]?.equals(oracle))) continue;
    const price = mockPriceFrom(instruction.data);
    if (price != null) points.push({ time, price: Number(price) / 1e6 });
  }
  return points;
}

async function loadMockHistory(key: string, oracle: PublicKey): Promise<PricePoint[]> {
  const stored: StoredHistory = { ...readHistories()[key] };
  let signatures;
  try {
    signatures = await patient(
      () => readConnection().getSignaturesForAddress(oracle, { limit: HISTORY_SIGNATURES }, "confirmed"),
      { attempts: 2 },
    );
  } catch (error) {
    if (Object.keys(stored).length > 0) return historyPoints(stored);
    throw error;
  }
  const missing = signatures
    .filter((entry) => !entry.err && entry.blockTime && !(entry.signature in stored))
    .slice(0, HISTORY_FETCHES);
  let added = false;
  for (const entry of missing) {
    let transaction: VersionedTransactionResponse | null;
    try {
      transaction = await getTransaction(entry.signature, HISTORY_TX_PER_WINDOW);
    } catch {
      break;
    }
    if (transaction) {
      const time = entry.blockTime ?? 0;
      stored[entry.signature] = [time, mockPoints(oracle, transaction, time).map((point) => point.price)];
      added = true;
    }
    await pause(HISTORY_GAP_MS);
  }
  if (added) writeHistory(key, stored);
  return historyPoints(stored);
}

export function stepCandles(points: PricePoint[], granularity: number, now: number, maxBars = 1500): Candle[] {
  if (points.length === 0) return [];
  const sorted = [...points].sort((left, right) => left.time - right.time);
  const end = Math.floor(Math.max(now, sorted.at(-1)!.time) / granularity) * granularity;
  const start = Math.max(Math.floor(sorted[0].time / granularity) * granularity, end - (maxBars - 1) * granularity);
  const candles: Candle[] = [];
  let index = 0;
  let price: number | null = null;
  while (index < sorted.length && sorted[index].time < start) price = sorted[index++].price;
  for (let time = start; time <= end; time += granularity) {
    let candle: Candle | null = price == null ? null : { time, open: price, high: price, low: price, close: price };
    while (index < sorted.length && sorted[index].time < time + granularity) {
      const next = sorted[index++].price;
      candle = candle
        ? { ...candle, high: Math.max(candle.high, next), low: Math.min(candle.low, next), close: next }
        : { time, open: next, high: next, low: next, close: next };
      price = next;
    }
    if (candle) candles.push(candle);
  }
  return candles;
}
