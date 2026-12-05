/**
 * End-to-end check against a deployed + set-up program:
 *   1. faucet test USDC
 *   2. open + close a basket on the real Pyth SOL/ETH markets
 *   3. open a basket on the demo markets and crash both prices,
 *      leaving it liquidatable for the keeper (run `yarn keeper --once` next)
 *
 * Run: yarn smoke
 */
import { BN } from "@coral-xyz/anchor";
import { getAccount, getAssociatedTokenAddressSync } from "@solana/spl-token";
import { loadProgram, pdas, symbolOf, USD } from "./common";

async function main() {
  const { program, wallet, connection } = loadProgram();
  const p = pdas(program.programId);
  const config = await program.account.config.fetch(p.config);
  const bySymbol = new Map<string, { index: number; oracle: any }>();
  for (let i = 0; i < config.marketCount; i++) {
    const m = await program.account.market.fetch(p.market(i));
    bySymbol.set(symbolOf(m.symbol), { index: i, oracle: m.oracle });
  }
  const userUsdc = getAssociatedTokenAddressSync(p.usdcMint, wallet.publicKey);
  const bal = async () => Number((await getAccount(connection, userUsdc)).amount) / USD;

  await program.methods.faucet(new BN(1000 * USD))
    .accountsPartial({ user: wallet.publicKey, config: p.config, usdcMint: p.usdcMint, userUsdc }).rpc();
  console.log(`✓ faucet → $${await bal()}`);

  const accounts = (id: number, a: string, b: string) => ({
    config: p.config,
    basket: p.basket(wallet.publicKey, id),
    marketA: p.market(bySymbol.get(a)!.index),
    oracleA: bySymbol.get(a)!.oracle,
    marketB: p.market(bySymbol.get(b)!.index),
    oracleB: bySymbol.get(b)!.oracle,
    vault: p.vault,
    ownerUsdc: userUsdc,
  });

  // 2. Real Pyth prices
  const id1 = Date.now();
  await program.methods.openBasket(new BN(id1), { long: {} }, new BN(50 * USD), new BN(50 * USD))
    .accountsPartial({ owner: wallet.publicKey, ...accounts(id1, "SOL", "ETH") }).rpc();
  const b1 = await program.account.basket.fetch(p.basket(wallet.publicKey, id1));
  console.log(`✓ opened Pyth basket: SOL @ $${b1.legs[0].entryPrice.toNumber() / USD}, ETH @ $${b1.legs[1].entryPrice.toNumber() / USD}`);
  await program.methods.closeBasket().accountsPartial({ owner: wallet.publicKey, ...accounts(id1, "SOL", "ETH") }).rpc();
  console.log(`✓ closed Pyth basket → balance $${await bal()}`);

  // 3. Demo markets: open, then crash both legs 30%
  const setPrice = (sym: string, usd: number) =>
    program.methods.setMockPrice(new BN(usd * USD))
      .accountsPartial({ admin: wallet.publicKey, config: p.config, mockOracle: bySymbol.get(sym)!.oracle }).rpc();
  await setPrice("SOL-D", 100);
  await setPrice("ETH-D", 2000);
  const id2 = id1 + 1;
  await program.methods.openBasket(new BN(id2), { long: {} }, new BN(50 * USD), new BN(50 * USD))
    .accountsPartial({ owner: wallet.publicKey, ...accounts(id2, "SOL-D", "ETH-D") }).rpc();
  await setPrice("SOL-D", 70);
  await setPrice("ETH-D", 1400);
  console.log(`✓ opened demo basket ${p.basket(wallet.publicKey, id2).toBase58()} and crashed SOL-D/ETH-D 30%`);
  console.log("  → run `yarn keeper --once` to liquidate it");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
