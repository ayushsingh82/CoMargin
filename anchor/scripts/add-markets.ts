import {
  addMarket,
  coinbasePrice,
  loadProgram,
  MARKETS,
  MAX_MARKETS,
  pdas,
  RPC_URL,
  symbolOf,
  writeDeployment,
  type MarketSpec,
} from "./common";

const DRY_RUN = process.argv.includes("--dry-run");

const describe = (spec: MarketSpec) =>
  spec.kind === "pyth" ? "pyth" : "mirror" in spec ? `mock, mirrors ${spec.mirror}` : "mock, demo";

async function main() {
  const { program, wallet } = loadProgram();
  const p = pdas(program.programId);
  console.log(`RPC ${RPC_URL}\nprogram ${program.programId.toBase58()}\nwallet ${wallet.publicKey.toBase58()}`);
  if (MARKETS.length > MAX_MARKETS) {
    throw new Error(`MARKETS lists ${MARKETS.length} markets; the program allows at most ${MAX_MARKETS}`);
  }

  const config = await program.account.config.fetchNullable(p.config);
  if (!config) throw new Error(`config ${p.config.toBase58()} not found; run yarn setup first`);

  const existing = await program.account.market.fetchMultiple(
    Array.from({ length: config.marketCount }, (_, i) => p.market(i)),
  );
  existing.forEach((m, i) => {
    const symbol = m ? symbolOf(m.symbol) : "(missing)";
    const expected = MARKETS[i]?.symbol;
    if (expected === undefined) {
      console.log(`· market ${i} ${symbol} exists (not in MARKETS)`);
      return;
    }
    if (symbol !== expected) {
      throw new Error(
        `market ${i} on chain is ${symbol}, but MARKETS in scripts/common.ts lists ${expected} at index ${i}. ` +
          "Markets are added in list order, so fix the list before adding more.",
      );
    }
    console.log(`· market ${i} ${symbol} exists`);
  });

  const missing = MARKETS.length - config.marketCount;
  const isAdmin = config.admin.equals(wallet.publicKey);
  if (missing <= 0) {
    console.log("· every market in MARKETS is on chain");
  } else if (!isAdmin) {
    const message = `only the admin ${config.admin.toBase58()} can add markets; set ANCHOR_WALLET to its keypair`;
    if (!DRY_RUN) throw new Error(message);
    console.log(`! ${message}`);
  }

  if (DRY_RUN) {
    for (let i = config.marketCount; i < MARKETS.length; i++) {
      const spec = MARKETS[i];
      const market = p.market(i);
      const oracle = spec.kind === "pyth" ? spec.priceUpdate : p.mock(market).toBase58();
      let price = "";
      if (spec.kind === "mock") {
        price = "mirror" in spec
          ? await coinbasePrice(spec.mirror).then((usd) => ` at $${usd}`, (e: Error) => ` (no price yet: ${e.message})`)
          : ` at $${spec.price}`;
      }
      console.log(`would add market ${i} ${spec.symbol} (${describe(spec)})${price}: market ${market.toBase58()}, oracle ${oracle}`);
    }
    console.log("dry run: nothing sent, deployment.json unchanged");
    return;
  }

  let failure: unknown = null;
  for (let i = config.marketCount; i < MARKETS.length; i++) {
    const spec = MARKETS[i];
    try {
      const added = await addMarket(program, wallet.publicKey, i, spec);
      console.log(
        `✓ market ${i} ${spec.symbol} (${describe(spec)})${added.price === null ? "" : ` at $${added.price}`}: ` +
          `market ${added.market.toBase58()}, oracle ${added.oracle.toBase58()}`,
      );
    } catch (e) {
      console.error(`✗ market ${i} ${spec.symbol} was not added; re-run to continue from here`);
      failure = e;
      break;
    }
  }

  const path = await writeDeployment(program);
  console.log(`✓ wrote ${path}`);
  if (failure) throw failure;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
