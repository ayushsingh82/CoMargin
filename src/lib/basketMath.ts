import {
  fromNumber,
  health,
  isolatedLiquidationPrice as isolatedLiquidationUnits,
  legPnl as legPnlUnits,
  liquidationPrice,
  sizeForNotional,
  toNumber,
  type LegView,
} from "./basket/basketMath";
import deployment from "./basket/deployment.json";
import { clamp, sum } from "./utils";

export const LEVERAGE = deployment.leverage;
export const MMR = deployment.mmrBps / 10_000;

export type Side = "long" | "short";

export const sideSign = (side: Side) => (side === "long" ? 1 : -1);

export type LegPosition = {
  entry: number;
  size: number;
};

export type PricedLeg = LegPosition & {
  price: number;
};

export type BasketSnapshot = {
  side: Side;
  margin: number;
  legs: PricedLeg[];
};

export type BasketMetrics = {
  pnls: number[];
  pnl: number;
  equity: number;
  notional: number;
  maintenance: number;
  marginRatio: number;
  health: number;
  buffer: number;
  roe: number;
  liquidatable: boolean;
};

const units = (value: number) => (Number.isFinite(value) ? fromNumber(value) : 0n);
const bps = (mmr: number) => Math.round(mmr * 10_000);
const view = (leg: PricedLeg): LegView => ({ size: units(leg.size), entry: units(leg.entry), price: units(leg.price) });
const priceOrNull = (value: bigint | null) => (value == null ? null : toNumber(value));

export function legPnl(side: Side, leg: PricedLeg) {
  return toNumber(legPnlUnits(side, units(leg.size), units(leg.entry), units(leg.price)));
}

export function basketMetrics(basket: BasketSnapshot, mmr = MMR): BasketMetrics {
  const pnls = basket.legs.map((leg) => legPnl(basket.side, leg));
  const pnl = sum(pnls);
  const state = health(basket.side, units(basket.margin), basket.legs.map(view), bps(mmr));
  const equity = toNumber(state.equity);
  const notional = toNumber(state.openNotional);
  const maintenance = toNumber(state.maintenance);
  const marginRatio = equity > 0 ? maintenance / equity : Number.POSITIVE_INFINITY;

  return {
    pnls,
    pnl,
    equity,
    notional,
    maintenance,
    marginRatio,
    health: clamp(1 - marginRatio, 0, 1),
    buffer: equity - maintenance,
    roe: basket.margin > 0 ? pnl / basket.margin : 0,
    liquidatable: state.liquidatable,
  };
}

export function legLiquidationPrice(
  basket: BasketSnapshot,
  index: number,
  mmr = MMR,
): number | null {
  const leg = basket.legs[index];
  if (!leg || leg.size <= 0) return null;
  return priceOrNull(liquidationPrice(basket.side, units(basket.margin), basket.legs.map(view), index, bps(mmr)));
}

export function isolatedLiquidationPrice(
  side: Side,
  leg: LegPosition,
  margin: number,
  mmr = MMR,
): number | null {
  if (leg.size <= 0 || leg.entry <= 0) return null;
  return priceOrNull(isolatedLiquidationUnits(side, units(margin), units(leg.size), units(leg.entry), bps(mmr)));
}

export type LegPlan = {
  margin: number;
  notional: number;
  size: number;
  entry: number;
};

export function planLegs(
  margin: number,
  weights: number[],
  prices: number[],
  leverage = LEVERAGE,
): LegPlan[] {
  return weights.map((weight, index) => {
    const legMargin = units(margin * weight);
    const notional = legMargin * BigInt(leverage);
    const entry = prices[index] ?? 0;
    return {
      margin: toNumber(legMargin),
      notional: toNumber(notional),
      size: entry > 0 ? toNumber(sizeForNotional(notional, units(entry))) : 0,
      entry,
    };
  });
}

export function priceMove(price: number | null, entry: number) {
  if (price == null || entry <= 0) return null;
  return price / entry - 1;
}

export type ScenarioLeg = {
  entry: number;
  size: number;
  margin: number;
  price: number;
};

export type IsolatedLegOutcome = {
  pnl: number;
  equity: number;
  maintenance: number;
  liquidated: boolean;
  liquidationPrice: number | null;
  value: number;
};

export function isolatedOutcome(side: Side, legs: ScenarioLeg[], mmr = MMR) {
  const results: IsolatedLegOutcome[] = legs.map((leg) => {
    const pnl = legPnl(side, leg);
    const equity = leg.margin + pnl;
    const maintenance = mmr * leg.size * leg.price;
    const liquidated = equity < maintenance;
    return {
      pnl,
      equity,
      maintenance,
      liquidated,
      liquidationPrice: isolatedLiquidationPrice(side, leg, leg.margin, mmr),
      value: liquidated ? 0 : equity,
    };
  });
  const deposited = sum(legs.map((leg) => leg.margin));
  const value = sum(results.map((result) => result.value));
  return { legs: results, deposited, value, pnl: value - deposited };
}

export function basketOutcome(side: Side, legs: ScenarioLeg[], mmr = MMR) {
  const margin = sum(legs.map((leg) => leg.margin));
  const snapshot: BasketSnapshot = { side, margin, legs };
  const metrics = basketMetrics(snapshot, mmr);
  const value = metrics.liquidatable ? 0 : metrics.equity;
  return {
    metrics,
    liquidationPrices: legs.map((_, index) => legLiquidationPrice(snapshot, index, mmr)),
    liquidated: metrics.liquidatable,
    deposited: margin,
    value,
    pnl: value - margin,
  };
}

export type RiskTone = "safe" | "watch" | "danger";

export function riskTone(marginRatio: number): RiskTone {
  if (marginRatio < 0.5) return "safe";
  if (marginRatio < 0.8) return "watch";
  return "danger";
}
