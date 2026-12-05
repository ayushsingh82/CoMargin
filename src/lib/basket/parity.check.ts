// Run: node src/lib/basket/parity.check.ts  — prints the same lines as the Rust parity test.
import { health, liquidationPrice, sizeForNotional, type Direction } from "./basketMath.ts";
const a = sizeForNotional(150_000_000n, 10_000_000n);
const b = sizeForNotional(150_000_000n, 20_000_000n);
const cases: [Direction, bigint, bigint][] = [
  ["long", 10_000_000n, 20_000_000n],
  ["long", 14_000_000n, 20_000_000n],
  ["short", 10_000_000n, 20_000_000n],
  ["short", 9_123_457n, 23_456_789n],
];
const opt = (v: bigint | null) => (v === null ? "None" : `Some(${v})`);
for (const [dir, pa, pb] of cases) {
  const legs = [{ size: a, entry: 10_000_000n, price: pa }, { size: b, entry: 20_000_000n, price: pb }];
  const h = health(dir, 100_000_000n, legs, 500);
  const d = dir === "long" ? "Long" : "Short";
  console.log(`PARITY ${d} ${h.equity} ${h.maintenance} ${h.openNotional} ${h.liquidatable} ${opt(liquidationPrice(dir, 100_000_000n, legs, 0, 500))} ${opt(liquidationPrice(dir, 100_000_000n, legs, 1, 500))}`);
}
