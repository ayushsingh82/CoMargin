"use client";

import { RotateCcw } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { AnimatedCounter } from "@/components/rareui/animated-counter";
import { Hint } from "@/components/ui/hint";
import { TokenIcon } from "@/components/ui/token-icon";
import {
  basketOutcome,
  isolatedOutcome,
  priceMove,
  riskTone,
  type Side,
} from "@/lib/basketMath";
import {
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
} from "@/lib/format";
import { clamp, cn, sum } from "@/lib/utils";

export type CompareLeg = {
  symbol: string;
  entry: number;
  size: number;
  margin: number;
};

export type ScenarioPreset = {
  label: string;
  moves: number[];
};

const MIN = -0.9;
const MAX = 0.9;

const position = (move: number) => ((clamp(move, MIN, MAX) - MIN) / (MAX - MIN)) * 100;

const pnlText = (value: number) =>
  Math.abs(value) < 0.005 ? "text-foreground" : value > 0 ? "text-long" : "text-short";

const toneText = {
  safe: "text-long",
  watch: "text-warning",
  danger: "text-short",
} as const;

const toneBar = {
  safe: "bg-long",
  watch: "bg-warning",
  danger: "bg-short",
} as const;

const markerTone = {
  short: { bar: "bg-short", text: "text-short" },
  warning: { bar: "bg-warning", text: "text-warning" },
} as const;

function Marker({
  move,
  label,
  tone,
  placement,
}: {
  move: number | null;
  label: string;
  tone: keyof typeof markerTone;
  placement: "above" | "below";
}) {
  if (move == null) return null;
  const outside = move < MIN || move > MAX;
  const at = position(move);
  return (
    <div
      className="pointer-events-none absolute top-0 bottom-0"
      style={{ left: `${at}%` }}
    >
      <span className={cn("absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full", markerTone[tone].bar)} />
      <span
        className={cn(
          "absolute -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-medium",
          placement === "above" ? "-top-0.5" : "-bottom-0.5",
          at < 12 && "translate-x-0",
          at > 88 && "-translate-x-full",
        )}
      >
        <span className={cn("rounded px-1 py-px", markerTone[tone].text)}>
          {label} {outside ? (move < MIN ? "< -90%" : "> +90%") : formatPct(move, 1)}
        </span>
      </span>
    </div>
  );
}

function LegSlider({
  leg,
  side,
  move,
  onMove,
  isolatedMove,
  basketMove,
}: {
  leg: CompareLeg;
  side: Side;
  move: number;
  onMove: (move: number) => void;
  isolatedMove: number | null;
  basketMove: number | null;
}) {
  const price = leg.entry * (1 + move);
  const dangerLeft = side === "long";
  const zone = (liq: number | null) => {
    if (liq == null) return { left: "0%", width: "0%" };
    const at = position(liq);
    return dangerLeft ? { left: "0%", width: `${at}%` } : { left: `${at}%`, width: `${100 - at}%` };
  };

  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 sm:grid-cols-[110px_1fr_104px]">
      <div className="flex items-center gap-2">
        <TokenIcon symbol={leg.symbol} size={22} />
        <div className="leading-tight">
          <p className="text-[13px] font-semibold">{leg.symbol}</p>
          <p className="font-mono text-[11px] text-faint">${formatPrice(leg.entry)}</p>
        </div>
      </div>

      <div className="relative col-span-2 row-start-2 h-14 sm:col-span-1 sm:col-start-2 sm:row-start-1">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-surface-2">
          <div className="absolute inset-y-0 bg-short/25" style={zone(isolatedMove)} />
          <div
            className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--warning)_0_3px,transparent_3px_7px)] opacity-45"
            style={zone(basketMove)}
          />
        </div>
        <span className="absolute top-1/2 left-1/2 h-4 w-px -translate-y-1/2 bg-border-strong" />
        <Marker move={isolatedMove} label="Iso liq" tone="short" placement="above" />
        <Marker move={basketMove} label="Basket liq" tone="warning" placement="below" />
        <input
          type="range"
          min={MIN * 100}
          max={MAX * 100}
          step={1}
          value={Math.round(move * 100)}
          onChange={(event) => onMove(Number(event.target.value) / 100)}
          aria-label={`${leg.symbol} price move`}
          aria-valuetext={`${formatPct(move, 0)}, $${formatPrice(price)}`}
          className="range absolute inset-x-0 top-1/2 -translate-y-1/2"
          style={{ "--track-a": "transparent", "--track-b": "transparent" } as CSSProperties}
        />
      </div>

      <div className="text-right leading-tight sm:col-start-3 sm:row-start-1">
        <p className={cn("font-mono text-[13px] font-semibold", move > 0 ? "text-long" : move < 0 ? "text-short" : "text-foreground")}>
          {formatPct(move, 0)}
        </p>
        <p className="font-mono text-[11px] text-muted-foreground">${formatPrice(price)}</p>
      </div>
    </div>
  );
}

function Status({ alive }: { alive: boolean }) {
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        alive ? "bg-long/12 text-long" : "bg-short/12 text-short",
      )}
    >
      {alive ? "Open" : "Liquidated"}
    </span>
  );
}

export function ScenarioCompare({
  side,
  legs,
  initialMoves,
  presets,
  liveMoves,
  className,
  dense,
}: {
  side: Side;
  legs: CompareLeg[];
  initialMoves?: number[];
  presets?: ScenarioPreset[];
  liveMoves?: number[] | null;
  className?: string;
  dense?: boolean;
}) {
  const [moves, setMoves] = useState<number[]>(
    () => initialMoves ?? legs.map(() => 0),
  );

  const priced = legs.map((leg, index) => ({
    ...leg,
    price: leg.entry * (1 + (moves[index] ?? 0)),
  }));
  const isolated = isolatedOutcome(side, priced);
  const basket = basketOutcome(side, priced);
  const tone = riskTone(basket.metrics.marginRatio);
  const deposited = basket.deposited;
  const allIsolatedDead = isolated.legs.every((leg) => leg.liquidated);
  const isolatedRecovery = sum(
    isolated.legs.map((leg, index) => (leg.liquidated ? 0 : legs[index].margin + Math.max(0, leg.pnl))),
  );
  const basketRecovery = basket.liquidated
    ? 0
    : deposited + sum(basket.metrics.pnls.map((pnl) => Math.max(0, pnl)));
  const liquidatedSymbols = legs
    .filter((_, index) => isolated.legs[index].liquidated)
    .map((leg) => leg.symbol)
    .join(" and ");
  const sign = side === "long" ? 1 : -1;
  const weakest = legs.reduce(
    (worst, leg, index) => (sign * (moves[index] ?? 0) < sign * (moves[worst] ?? 0) ? index : worst),
    0,
  );
  const weakestBasketMove = priceMove(basket.liquidationPrices[weakest], legs[weakest].entry);
  const weakestIsolatedMove = priceMove(isolated.legs[weakest].liquidationPrice, legs[weakest].entry);

  const verdict = basket.liquidated
    ? allIsolatedDead
      ? "Both legs fell together, so both modes are liquidated. Basket margin helps when legs move apart, not when they crash as one."
      : `The basket is liquidated as a whole, while isolated margin keeps ${formatUsd(isolated.value)}. This is the tradeoff: the legs share one fate.`
    : liquidatedSymbols
      ? `Isolated margin already liquidated ${liquidatedSymbols} and locked in that loss. The basket is still open with ${formatUsd(basket.value)}. If ${liquidatedSymbols} bounces back to entry, the basket is worth ${formatUsd(basketRecovery)} while isolated stays at ${formatUsd(isolatedRecovery)}.`
      : weakestBasketMove != null && weakestIsolatedMove != null
        ? `Neither mode is liquidated yet. ${legs[weakest].symbol} has more room in the basket: it is liquidated at ${formatPct(weakestBasketMove, 1)} from entry instead of ${formatPct(weakestIsolatedMove, 1)}.`
        : "Neither mode is liquidated at these prices.";

  const setMove = (index: number, move: number) =>
    setMoves((current) => current.map((value, position) => (position === index ? move : value)));

  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[13px] font-semibold">Move the prices</p>
            <p className="text-[12px] text-muted-foreground">
              Drag a leg past the markers. The basket marker moves as the other leg moves.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {liveMoves && (
              <button
                type="button"
                onClick={() => setMoves(liveMoves)}
                className="press inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-primary/12 px-2.5 text-[12px] font-medium text-primary hover:bg-primary/18"
              >
                <span className="size-1.5 animate-live rounded-full bg-primary" />
                Live prices
              </button>
            )}
            {presets?.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setMoves(preset.moves)}
                className="press h-7 cursor-pointer rounded-md bg-surface-2 px-2.5 font-mono text-[11px] text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              >
                {preset.label}
              </button>
            ))}
            <button
              type="button"
              aria-label="Reset prices to entry"
              onClick={() => setMoves(legs.map(() => 0))}
              className="press grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            >
              <RotateCcw className="size-3.5" />
            </button>
          </div>
        </div>
        <div className={cn("mt-3 flex flex-col", dense ? "gap-1" : "gap-2")}>
          {legs.map((leg, index) => (
            <LegSlider
              key={`${leg.symbol}-${index}`}
              leg={leg}
              side={side}
              move={moves[index] ?? 0}
              onMove={(move) => setMove(index, move)}
              isolatedMove={priceMove(isolated.legs[index].liquidationPrice, leg.entry)}
              basketMove={priceMove(basket.liquidationPrices[index], leg.entry)}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-surface p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold">Isolated margin</p>
              <p className="text-[12px] text-muted-foreground">Each leg stands alone</p>
            </div>
            <span className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
              {legs.map((leg) => formatUsd(leg.margin)).join(" + ")}
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <AnimatedCounter value={isolated.value} decimals={2} prefix="$" className="font-mono text-[26px] font-semibold tracking-[-0.02em]" />
            <span className={cn("font-mono text-[13px]", pnlText(isolated.pnl))}>
              {formatSignedUsd(isolated.pnl)}
            </span>
          </div>
          <ul className="mt-4 flex flex-col gap-2">
            {isolated.legs.map((leg, index) => (
              <li key={legs[index].symbol} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                <div className="flex items-center gap-2">
                  <TokenIcon symbol={legs[index].symbol} size={16} />
                  <span className="text-[12px] font-medium">{legs[index].symbol}</span>
                  <Status alive={!leg.liquidated} />
                </div>
                <div className="text-right">
                  <p className="font-mono text-[12px]">{formatUsd(leg.value)}</p>
                  <p className="font-mono text-[10px] text-faint">
                    liq {leg.liquidationPrice ? `$${formatPrice(leg.liquidationPrice)}` : "none"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              If losing legs bounce back
              <Hint>Every leg in a loss returns to its entry price. A liquidated leg stays closed, so its margin is gone.</Hint>
            </span>
            <span className="font-mono font-semibold">{formatUsd(isolatedRecovery)}</span>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-2xl border border-primary/35 bg-surface p-4 shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_7%,transparent)] sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[13px] font-semibold">Basket margin</p>
              <p className="text-[12px] text-muted-foreground">Legs share one balance</p>
            </div>
            <span className="rounded-md bg-primary/12 px-2 py-0.5 text-[11px] font-medium text-primary">
              {formatUsd(deposited)} shared
            </span>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <AnimatedCounter value={basket.value} decimals={2} prefix="$" className="font-mono text-[26px] font-semibold tracking-[-0.02em]" />
            <span className={cn("font-mono text-[13px]", pnlText(basket.pnl))}>
              {formatSignedUsd(basket.pnl)}
            </span>
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>
                Equity <span className="font-mono text-foreground">{formatUsd(basket.metrics.equity)}</span>
                {" vs maintenance "}
                <span className="font-mono text-foreground">{formatUsd(basket.metrics.maintenance)}</span>
              </span>
              <span className={cn("font-mono", toneText[tone])}>
                {Number.isFinite(basket.metrics.marginRatio)
                  ? formatPct(basket.metrics.marginRatio, 1).replace("+", "")
                  : "100%+"}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className={cn("h-full rounded-full transition-[width,background-color] duration-500", toneBar[tone])}
                style={{ width: `${Math.min(100, basket.metrics.marginRatio * 100)}%` }}
              />
            </div>
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {legs.map((leg, index) => {
              const liq = basket.liquidationPrices[index];
              return (
                <li key={leg.symbol} className="flex items-center justify-between gap-3 rounded-lg bg-surface-2 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <TokenIcon symbol={leg.symbol} size={16} />
                    <span className="text-[12px] font-medium">{leg.symbol}</span>
                    <Status alive={!basket.liquidated} />
                  </div>
                  <div className="text-right">
                    <p className={cn("font-mono text-[12px]", pnlText(basket.metrics.pnls[index]))}>
                      {formatSignedUsd(basket.metrics.pnls[index])}
                    </p>
                    <p className="font-mono text-[10px] text-faint">
                      liq {liq ? `$${formatPrice(liq)}` : "none"}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              If losing legs bounce back
              <Hint>Every leg in a loss returns to its entry price. An open basket gets the whole loss back.</Hint>
            </span>
            <span className="font-mono font-semibold text-primary">{formatUsd(basketRecovery)}</span>
          </div>
        </div>
      </div>

      <p className="rounded-xl border border-dashed border-border-strong px-4 py-3 text-[13px] leading-relaxed text-muted-foreground">
        {verdict}
      </p>
    </div>
  );
}
