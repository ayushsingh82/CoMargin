/**
 * Demo tool: set the price of an admin-priced (mock) market.
 * Run: yarn price SOL-D 70
 */
import { BN } from "@coral-xyz/anchor";
import { loadProgram, pdas, symbolOf, USD } from "./common";

async function main() {
  const [symbol, usd] = process.argv.slice(2);
  if (!symbol || !usd) throw new Error("usage: yarn price <SYMBOL> <USD>");
  const { program, wallet } = loadProgram();
  const p = pdas(program.programId);
  const config = await program.account.config.fetch(p.config);
  for (let i = 0; i < config.marketCount; i++) {
    const m = await program.account.market.fetch(p.market(i));
    if (symbolOf(m.symbol) !== symbol) continue;
    if (!("mock" in m.oracleKind)) throw new Error(`${symbol} uses Pyth; only demo markets can be moved`);
    await program.methods
      .setMockPrice(new BN(Math.round(Number(usd) * USD)))
      .accountsPartial({ admin: wallet.publicKey, config: p.config, mockOracle: m.oracle })
      .rpc();
    console.log(`✓ ${symbol} = $${usd}`);
    return;
  }
  throw new Error(`market ${symbol} not found`);
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
