import {
  MMR,
  isolatedLiquidationPrice,
  legLiquidationPrice,
  planLegs,
  sideSign,
  type BasketSnapshot,
  type Side,
} from "@/lib/basketMath";
import { sum } from "@/lib/utils";
import type { Draft } from "./ui-store";

export const MIN_MARGIN = 10;
export const MIN_SPLIT = 0.1;
export const MAX_SPLIT = 0.9;

export function parseAmount(value: string) {
  const parsed = Number(value.replace(/[,\s$]/g, ""));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function parseOptional(value: string) {
  const amount = parseAmount(value);
  return amount > 0 ? amount : null;
}

export function sanitizeDecimal(value: string, decimals = 8) {
  const cleaned = value.replace(/[^\d.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  if (rest.length === 0) return whole;
  return `${whole}.${rest.join("").slice(0, decimals)}`;
}

export type PreviewLeg = {
  symbol: string;
  price: number;
  weight: number;
  margin: number;
  notional: number;
  size: number;
  basketLiq: number | null;
  isolatedLiq: number | null;
  tp: number | null;
  sl: number | null;
};

export type DraftPreview = {
  ready: boolean;
  side: Side;
  margin: number;
  legs: PreviewLeg[];
  notional: number;
  maintenance: number;
  tpPnl: number | null;
  slPnl: number | null;
};

export function previewDraft(
  draft: Draft,
  prices: Record<string, number | undefined>,
): DraftPreview {
  const margin = parseAmount(draft.margin);
  const weights = [draft.split, 1 - draft.split];
  const legPrices = draft.symbols.map((symbol) => prices[symbol] ?? 0);
  const ready = legPrices.every((price) => price > 0);
  const plan = planLegs(margin, weights, legPrices);
  const snapshot: BasketSnapshot = {
    side: draft.side,
    margin,
    legs: plan.map((leg) => ({ entry: leg.entry, size: leg.size, price: leg.entry })),
  };
  const legs = plan.map((leg, index) => ({
    symbol: draft.symbols[index],
    price: leg.entry,
    weight: weights[index],
    margin: leg.margin,
    notional: leg.notional,
    size: leg.size,
    basketLiq: ready && margin > 0 ? legLiquidationPrice(snapshot, index) : null,
    isolatedLiq:
      ready && leg.margin > 0 ? isolatedLiquidationPrice(draft.side, leg, leg.margin) : null,
    tp: parseOptional(draft.legTp[index]),
    sl: parseOptional(draft.legSl[index]),
  }));
  const notional = sum(legs.map((leg) => leg.notional));

  return {
    ready,
    side: draft.side,
    margin,
    legs,
    notional,
    maintenance: MMR * notional,
    tpPnl: parseOptional(draft.tpPnl),
    slPnl: parseOptional(draft.slPnl),
  };
}

export type TriggerIssue = { message: string; blocking: boolean };

export function triggerIssue(
  side: Side,
  kind: "tp" | "sl",
  trigger: number | null,
  { entry = null, mark, liquidation }: { entry?: number | null; mark: number | null; liquidation: number | null },
): TriggerIssue | null {
  const basis = entry ?? mark;
  if (trigger == null || basis == null) return null;
  const sign = sideSign(side);
  const label = entry != null ? "entry" : "mark";
  const gain = sign * (trigger - basis);
  if (kind === "tp" && gain <= 0) {
    return {
      message: `Take profit must be ${side === "long" ? "above" : "below"} the ${label} price.`,
      blocking: true,
    };
  }
  if (kind === "sl" && gain >= 0) {
    return {
      message: `Stop loss must be ${side === "long" ? "below" : "above"} the ${label} price.`,
      blocking: true,
    };
  }
  if (entry != null && mark != null) {
    const past = sign * (trigger - mark);
    if ((kind === "tp" && past <= 0) || (kind === "sl" && past >= 0)) {
      return { message: "The mark is already past this price, so the keeper closes the leg right away.", blocking: false };
    }
  }
  if (kind === "sl" && liquidation != null && sign * (trigger - liquidation) <= 0) {
    return {
      message: "This stop is past the current liquidation price, so the basket may be liquidated first.",
      blocking: false,
    };
  }
  return null;
}

export const triggerFillNote = (onChain: boolean) =>
  `Not a limit order. Once a level is crossed, the ${
    onChain ? "keeper bot closes at the on-chain oracle price" : "demo keeper closes at the live price"
  }, so the fill can differ from the level.`;

export function legPnlAt(side: Side, entry: number, size: number, price: number) {
  return sideSign(side) * size * (price - entry);
}
