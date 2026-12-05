import { clamp, sum } from "./utils";

export const LEVERAGE = 3;
export const MMR = 0.05;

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

export function legPnl(side: Side, leg: PricedLeg) {
  return sideSign(side) * leg.size * (leg.price - leg.entry);
}

export function basketMetrics(basket: BasketSnapshot, mmr = MMR): BasketMetrics {
  const pnls = basket.legs.map((leg) => legPnl(basket.side, leg));
  const pnl = sum(pnls);
  const equity = basket.margin + pnl;
  const notional = sum(basket.legs.map((leg) => leg.size * leg.price));
  const maintenance = mmr * notional;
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
    liquidatable: equity < maintenance,
  };
}

export function legLiquidationPrice(
  basket: BasketSnapshot,
  index: number,
  mmr = MMR,
): number | null {
  const leg = basket.legs[index];
  if (!leg || leg.size <= 0) return null;

  const sign = sideSign(basket.side);
  const others = basket.legs.filter((_, position) => position !== index);
  const otherPnl = sum(others.map((other) => legPnl(basket.side, other)));
  const otherNotional = sum(others.map((other) => other.size * other.price));
  const cushion = basket.margin + otherPnl - mmr * otherNotional;
  const price = (leg.size * leg.entry - sign * cushion) / (leg.size * (1 - sign * mmr));

  return Number.isFinite(price) && price > 0 ? price : null;
}

export function isolatedLiquidationPrice(
  side: Side,
  leg: LegPosition,
  margin: number,
  mmr = MMR,
): number | null {
  if (leg.size <= 0) return null;
  const sign = sideSign(side);
  const price = (leg.size * leg.entry - sign * margin) / (leg.size * (1 - sign * mmr));
  return Number.isFinite(price) && price > 0 ? price : null;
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
    const legMargin = margin * weight;
    const notional = legMargin * leverage;
    const entry = prices[index] ?? 0;
    return {
      margin: legMargin,
      notional,
      size: entry > 0 ? notional / entry : 0,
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
