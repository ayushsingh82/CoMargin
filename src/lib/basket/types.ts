/**
 * UI-facing shapes for the basket program. These are what the frontend works
 * with; `fromChain.ts` converts on-chain accounts into them. Build UI against
 * `mocks.ts` until the program is wired in.
 *
 * All money/price/size fields are bigint in 6-decimal fixed point
 * (1 USDC = 1_000_000n). Use toNumber() from basketMath for display.
 */

import type { Direction } from "./basketMath";

export type { Direction };

export type BasketStatus = "open" | "closed" | "liquidated";
export type OracleKind = "pyth" | "mock";

export interface Market {
  address: string;
  index: number;
  symbol: string;
  oracleKind: OracleKind;
  oracle: string;
  oiLong: bigint;
  oiShort: bigint;
}

export interface Leg {
  market: string;
  /** Token units, 6 decimals. */
  size: bigint;
  entryPrice: bigint;
  /** Margin the user allocated (sets size). PnL is shared across the basket. */
  margin: bigint;
  /** 0n = not set. */
  tpPrice: bigint;
  slPrice: bigint;
  isOpen: boolean;
}

export interface Basket {
  address: string;
  owner: string;
  id: bigint;
  direction: Direction;
  status: BasketStatus;
  leverage: number;
  /** USDC deposited at open. */
  deposit: bigint;
  /** Margin pool: deposit + realized PnL. Can be negative. */
  collateral: bigint;
  legs: [Leg, Leg];
  /** Basket TP/SL on total PnL in USDC. 0n = not set. */
  tpPnl: bigint;
  slPnl: bigint;
  openedAt: number;
}

export interface ProtocolConfig {
  admin: string;
  usdcMint: string;
  vault: string;
  leverage: number;
  mmrBps: number;
  liqRewardBps: number;
  maxPriceAge: number;
  faucetCap: bigint;
  marketCount: number;
}

/** Live view of a basket at current prices, computed with basketMath. */
export interface BasketLive {
  basket: Basket;
  prices: [bigint, bigint];
  legPnl: [bigint, bigint];
  equity: bigint;
  /** equity - deposit */
  totalPnl: bigint;
  maintenance: bigint;
  liquidatable: boolean;
  /** Basket-margin liquidation price per leg (null = protected / closed). */
  liqPrice: [bigint | null, bigint | null];
  /** What the liquidation price would be with isolated margin, for comparison. */
  isolatedLiqPrice: [bigint | null, bigint | null];
}
