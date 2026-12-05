/**
 * Basket margin math. Mirrors anchor/programs/basket/src/math.rs 1:1, using
 * bigint so results match the program to the last unit.
 *
 * Units: USDC amounts and USD prices use 6 decimals. Sizes are token units
 * with 6 decimals, so notional = size * price / 1e6.
 */

export type Direction = "long" | "short";

export const SCALE = 1_000_000n;
export const BPS = 10_000n;

/** One open leg as seen by the math. All values in 6-decimal fixed point. */
export interface LegView {
  size: bigint;
  entry: bigint;
  price: bigint;
}

export interface Health {
  /** collateral + Σ unrealized PnL of open legs */
  equity: bigint;
  /** mmr × Σ open notional at current prices */
  maintenance: bigint;
  /** Σ open notional at current prices */
  openNotional: bigint;
  liquidatable: boolean;
}

export function sizeForNotional(notional: bigint, price: bigint): bigint {
  if (price === 0n) throw new Error("price is zero");
  return (notional * SCALE) / price;
}

export function notional(size: bigint, price: bigint): bigint {
  return (size * price) / SCALE;
}

export function legPnl(dir: Direction, size: bigint, entry: bigint, price: bigint): bigint {
  const pnl = ((price - entry) * size) / SCALE;
  return dir === "long" ? pnl : -pnl;
}

export function health(dir: Direction, collateral: bigint, legs: LegView[], mmrBps: number): Health {
  let equity = collateral;
  let openNotional = 0n;
  for (const l of legs) {
    equity += legPnl(dir, l.size, l.entry, l.price);
    openNotional += notional(l.size, l.price);
  }
  const maintenance = (openNotional * BigInt(mmrBps)) / BPS;
  return { equity, maintenance, openNotional, liquidatable: openNotional > 0n && equity < maintenance };
}

/**
 * Price at which legs[i] liquidates the whole basket, holding every other leg
 * at its current price. null = no positive price liquidates it (fully protected).
 */
export function liquidationPrice(
  dir: Direction,
  collateral: bigint,
  legs: LegView[],
  i: number,
  mmrBps: number,
): bigint | null {
  const leg = legs[i];
  if (!leg || leg.size === 0n) return null;
  let othersPnl = 0n;
  let othersNotional = 0n;
  legs.forEach((l, j) => {
    if (j !== i) {
      othersPnl += legPnl(dir, l.size, l.entry, l.price);
      othersNotional += notional(l.size, l.price);
    }
  });
  const m = BigInt(mmrBps);
  const q = leg.size;
  const e = leg.entry;
  let num: bigint;
  let den: bigint;
  if (dir === "long") {
    num = m * othersNotional - BPS * (collateral + othersPnl) + (BPS * q * e) / SCALE;
    den = q * (BPS - m);
  } else {
    num = BPS * (collateral + othersPnl) + (BPS * q * e) / SCALE - m * othersNotional;
    den = q * (BPS + m);
  }
  if (num <= 0n) return null;
  const p = (num * SCALE) / den;
  return p > 0n ? p : null;
}

/** Liquidation price of a single isolated leg with only its own margin, for the comparison view. */
export function isolatedLiquidationPrice(
  dir: Direction,
  margin: bigint,
  size: bigint,
  entry: bigint,
  mmrBps: number,
): bigint | null {
  return liquidationPrice(dir, margin, [{ size, entry, price: entry }], 0, mmrBps);
}

// ---------------------------------------------------------------- UI helpers

/** 6-decimal fixed point → number (for display only, never feed back into math). */
export const toNumber = (v: bigint): number => Number(v) / 1e6;

/** number → 6-decimal fixed point. */
export const fromNumber = (v: number): bigint => BigInt(Math.round(v * 1e6));

/** Percent move from entry to a price, e.g. -0.596 for a 59.6% drop. */
export const pctMove = (entry: bigint, price: bigint): number => (Number(price) - Number(entry)) / Number(entry);
