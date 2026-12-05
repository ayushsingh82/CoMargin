/**
 * Keeper bot: watches every open basket and calls
 *   - liquidate        when basket equity < maintenance margin
 *   - execute_trigger  when a leg or basket TP/SL is hit
 * Both instructions are permissionless; the program re-checks everything on-chain,
 * so a wrong local guess just fails harmlessly.
 *
 *
 * If the keeper wallet is the protocol admin, it also re-posts each demo (mock)
 * market's current price once it is half as old as max_price_age, so demo
 * markets never go stale between scripted moves. Disable with KEEPER_REFRESH_DEMO=0.
 *
 * Run: yarn keeper            (loop every KEEPER_INTERVAL_MS, default 3000)
 *      yarn keeper --once     (single pass, for testing)
 */
import { BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import { health, legPnl, type Direction, type LegView } from "../../src/lib/basket/basketMath";
import { loadProgram, pdas, readPrice, RPC_URL, symbolOf } from "../scripts/common";

const INTERVAL = Number(process.env.KEEPER_INTERVAL_MS ?? 3000);
const ONCE = process.argv.includes("--once");
const REFRESH_DEMO = process.env.KEEPER_REFRESH_DEMO !== "0";

const { program, wallet, connection } = loadProgram();
const p = pdas(program.programId);
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

type MarketAcc = Awaited<ReturnType<typeof program.account.market.fetch>>;
const marketCache = new Map<string, MarketAcc>();
async function market(key: PublicKey) {
  const k = key.toBase58();
  if (!marketCache.has(k)) marketCache.set(k, await program.account.market.fetch(key));
  return marketCache.get(k)!;
}

let keeperUsdc: PublicKey;

async function pass() {
  const config = await program.account.config.fetch(p.config);
  const baskets = (await program.account.basket.all()).filter((b) => "open" in b.account.status);
  const now = Math.floor(Date.now() / 1000);

  for (const { publicKey: basket, account: b } of baskets) {
    const dir: Direction = "long" in b.direction ? "long" : "short";
    const markets = await Promise.all(b.legs.map((l) => market(l.market)));
    const prices: bigint[] = [];
    try {
      for (let i = 0; i < b.legs.length; i++) {
        if (!b.legs[i].isOpen) { prices.push(0n); continue; }
        const { price, publishTime } = await readPrice(program, markets[i]);
        if (now - publishTime > config.maxPriceAge) throw new Error(`${symbolOf(markets[i].symbol)} price is stale`);
        prices.push(price);
      }
    } catch (e) {
      log(`skip ${basket.toBase58().slice(0, 6)}: ${(e as Error).message}`);
      continue;
    }

    const views: LegView[] = b.legs
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => l.isOpen)
      .map(({ l, i }) => ({ size: BigInt(l.size.toString()), entry: BigInt(l.entryPrice.toString()), price: prices[i] }));
    const collateral = BigInt(b.collateral.toString());
    const h = health(dir, collateral, views, config.mmrBps);

    let action: "liquidate" | "executeTrigger" | null = null;
    if (h.liquidatable) {
      action = "liquidate";
    } else {
      const pnl = h.equity - BigInt(b.deposit.toString());
      const tp = BigInt(b.tpPnl.toString());
      const sl = BigInt(b.slPnl.toString());
      const basketHit = (tp > 0n && pnl >= tp) || (sl > 0n && pnl <= -sl);
      const legHit = b.legs.some((l, i) => {
        if (!l.isOpen) return false;
        const px = prices[i];
        const ltp = BigInt(l.tpPrice.toString());
        const lsl = BigInt(l.slPrice.toString());
        return dir === "long"
          ? (ltp > 0n && px >= ltp) || (lsl > 0n && px <= lsl)
          : (ltp > 0n && px <= ltp) || (lsl > 0n && px >= lsl);
      });
      if (basketHit || legHit) action = "executeTrigger";
    }
    if (!action) continue;

    const legPnls = b.legs.map((l, i) =>
      l.isOpen ? legPnl(dir, BigInt(l.size.toString()), BigInt(l.entryPrice.toString()), prices[i]) : 0n);
    const fmt = (v: bigint) => (Number(v) / 1e6).toFixed(2);
    log(`${action} ${basket.toBase58().slice(0, 6)} equity $${fmt(h.equity)} maint $${fmt(h.maintenance)} legPnl [${legPnls.map(fmt).join(", ")}]`);

    try {
      const sig = await program.methods[action]()
        .accountsPartial({
          keeper: wallet.publicKey,
          config: p.config,
          basket,
          marketA: b.legs[0].market,
          oracleA: markets[0].oracle,
          marketB: b.legs[1].market,
          oracleB: markets[1].oracle,
          vault: p.vault,
          ownerUsdc: getAssociatedTokenAddressSync(p.usdcMint, b.owner),
          keeperUsdc,
        })
        .rpc();
      log(`  ✓ ${sig}`);
    } catch (e) {
      log(`  ✗ ${(e as Error).message.split("\n")[0]}`);
    }
  }
  return baskets.length;
}

/** Re-post demo market prices before they go stale. Only works when the keeper is the admin. */
async function refreshDemoPrices() {
  const config = await program.account.config.fetch(p.config);
  if (!REFRESH_DEMO || !config.admin.equals(wallet.publicKey)) return;
  const now = Math.floor(Date.now() / 1000);
  for (let i = 0; i < config.marketCount; i++) {
    const m = await market(p.market(i));
    if (!("mock" in m.oracleKind)) continue;
    const mock = await program.account.mockOracle.fetch(m.oracle);
    const age = now - mock.publishTime.toNumber();
    if (age < config.maxPriceAge / 2) continue;
    try {
      await program.methods
        .setMockPrice(new BN(mock.price.toString()))
        .accountsPartial({ admin: wallet.publicKey, config: p.config, mockOracle: m.oracle })
        .rpc();
      log(`refreshed ${symbolOf(m.symbol)} at $${(mock.price.toNumber() / 1e6).toFixed(2)} (was ${age}s old)`);
    } catch (e) {
      log(`  ✗ refresh ${symbolOf(m.symbol)}: ${(e as Error).message.split("\n")[0]}`);
    }
  }
}

async function main() {
  log(`keeper ${wallet.publicKey.toBase58()} on ${RPC_URL}`);
  keeperUsdc = (await getOrCreateAssociatedTokenAccount(connection, wallet, p.usdcMint, wallet.publicKey)).address;
  if (ONCE) {
    await refreshDemoPrices();
    log(`checked ${await pass()} open baskets`);
    return;
  }
  for (;;) {
    try {
      await refreshDemoPrices();
      await pass();
    } catch (e) {
      log("pass failed:", (e as Error).message);
    }
    await new Promise((r) => setTimeout(r, INTERVAL));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
