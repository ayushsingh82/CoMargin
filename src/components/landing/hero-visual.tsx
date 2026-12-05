"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { AnimatedCounter } from "@/components/rareui/animated-counter";
import FluidOrb from "@/components/rareui/fluid-orb";
import { PairIcon, TokenIcon } from "@/components/ui/token-icon";
import {
  basketOutcome,
  isolatedOutcome,
  LEVERAGE,
  priceMove,
  riskTone,
} from "@/lib/basketMath";
import { formatPct, formatPrice, formatSignedUsd, formatUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

const LEGS = [
  { symbol: "AVAX", entry: 20, margin: 50 },
  { symbol: "LINK", entry: 10, margin: 50 },
].map((leg) => ({ ...leg, size: (leg.margin * LEVERAGE) / leg.entry }));

const FRAMES: [number, number][] = [
  [0, 0],
  [0.05, -0.08],
  [0.12, -0.17],
  [0.2, -0.27],
  [0.27, -0.36],
  [0.33, -0.44],
  [0.25, -0.34],
  [0.15, -0.21],
  [0.06, -0.09],
];

const toneBar = {
  safe: "bg-long",
  watch: "bg-warning",
  danger: "bg-short",
} as const;

export function HeroVisual() {
  const reduced = useReducedMotion();
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timer = window.setInterval(
      () => setFrame((value) => (value + 1) % FRAMES.length),
      1900,
    );
    return () => window.clearInterval(timer);
  }, [reduced]);

  const moves = reduced ? FRAMES[5] : FRAMES[frame];
  const legs = LEGS.map((leg, index) => ({
    ...leg,
    price: leg.entry * (1 + moves[index]),
  }));
  const basket = basketOutcome("long", legs);
  const isolated = isolatedOutcome("long", legs);
  const tone = riskTone(basket.metrics.marginRatio);
  const isolatedHit = isolated.legs.findIndex((leg) => leg.liquidated);

  return (
    <div className="relative mx-auto w-full max-w-[500px] animate-enter lg:mr-0">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 -top-24 -z-10 opacity-75 dark:opacity-55"
      >
        <FluidOrb size={300} color="#7a68ff" />
      </div>

      <div className="elevated relative overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <PairIcon symbols={["AVAX", "LINK"]} size={22} />
            <div className="leading-tight">
              <p className="text-[14px] font-semibold">AVAX + LINK</p>
              <p className="text-[11px] text-muted-foreground">Basket margin</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-long/12 px-2 py-0.5 text-[11px] font-semibold text-long">
              Long
            </span>
            <span className="rounded-md bg-surface-2 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
              {LEVERAGE}x
            </span>
          </div>
        </div>

        <div className="px-5 pt-4">
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-[11px] text-muted-foreground">Basket equity</p>
              <AnimatedCounter
                value={basket.metrics.equity}
                decimals={2}
                prefix="$"
                className="font-mono text-[30px] font-semibold tracking-[-0.02em]"
              />
            </div>
            <div className="pb-2 text-right">
              <p className="text-[11px] text-muted-foreground">Margin $100.00</p>
              <p
                className={cn(
                  "font-mono text-[13px] font-medium",
                  basket.metrics.pnl >= 0 ? "text-long" : "text-short",
                )}
              >
                {formatSignedUsd(basket.metrics.pnl)} ({formatPct(basket.metrics.roe, 1)})
              </p>
            </div>
          </div>

          <div className="mt-3">
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>Margin ratio</span>
              <span className="font-mono">{formatPct(basket.metrics.marginRatio, 1).replace("+", "")}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className={cn("h-full rounded-full transition-[width,background-color] duration-700 ease-out", toneBar[tone])}
                style={{ width: `${Math.min(100, basket.metrics.marginRatio * 100)}%` }}
              />
            </div>
          </div>
        </div>

        <ul className="mt-4 divide-y divide-border border-y border-border">
          {legs.map((leg, index) => {
            const pnl = basket.metrics.pnls[index];
            const basketLiq = basket.liquidationPrices[index];
            const isoLiq = isolated.legs[index].liquidationPrice;
            const isoDead = isolated.legs[index].liquidated;
            return (
              <li key={leg.symbol} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 px-5 py-3">
                <div className="flex items-center gap-2.5">
                  <TokenIcon symbol={leg.symbol} size={20} />
                  <span className="text-[13px] font-semibold">{leg.symbol}</span>
                  <span className="font-mono text-[12px] text-muted-foreground">
                    ${formatPrice(leg.price)}
                  </span>
                  <span
                    className={cn(
                      "font-mono text-[11px]",
                      moves[index] >= 0 ? "text-long" : "text-short",
                    )}
                  >
                    {formatPct(moves[index], 1)}
                  </span>
                </div>
                <span
                  className={cn(
                    "text-right font-mono text-[13px] font-medium",
                    pnl >= 0 ? "text-long" : "text-short",
                  )}
                >
                  {formatSignedUsd(pnl)}
                </span>
                <div className="col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[30px] text-[11px]">
                  <span className="text-muted-foreground">
                    Basket liq{" "}
                    <span className="font-mono text-warning">
                      {basketLiq ? `$${formatPrice(basketLiq)}` : "none"}
                    </span>
                    {basketLiq && (
                      <span className="font-mono text-faint">
                        {" "}
                        ({formatPct(priceMove(basketLiq, leg.entry), 1)})
                      </span>
                    )}
                  </span>
                  <span className={cn("text-faint", isoDead && "text-short")}>
                    Isolated{" "}
                    <span className={cn("font-mono", isoDead && "line-through")}>
                      {isoLiq ? `$${formatPrice(isoLiq)}` : "none"}
                    </span>
                    {isoDead && <span className="ml-1 font-medium">liquidated</span>}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="grid grid-cols-2 divide-x divide-border text-[12px]">
          <div className="px-5 py-3">
            <p className="text-faint">Isolated margin</p>
            <p className={cn("mt-0.5 font-medium", isolatedHit >= 0 ? "text-short" : "text-foreground")}>
              {isolatedHit >= 0
                ? `${legs[isolatedHit].symbol} wiped, ${formatSignedUsd(-legs[isolatedHit].margin)}`
                : "Both legs open"}
            </p>
          </div>
          <div className="px-5 py-3">
            <p className="text-faint">Basket margin</p>
            <p className={cn("mt-0.5 font-medium", basket.liquidated ? "text-short" : "text-long")}>
              {basket.liquidated ? "Liquidated" : `Both open, ${formatUsd(basket.value)}`}
            </p>
          </div>
        </div>
      </div>

      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -bottom-14 left-3 hidden items-end gap-1 text-primary transition-opacity duration-500 sm:flex",
          isolatedHit >= 0 ? "opacity-100" : "opacity-0",
        )}
      >
        <svg viewBox="0 0 60 44" className="mb-3 h-9 w-12 -scale-x-100 rotate-[200deg]" fill="none">
          <path d="M4 6c14 2 30 10 42 30" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M37 33l9 4 1-10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="font-hand -rotate-3 text-[22px] leading-none">
          AVAX’s profit is holding LINK up
        </span>
      </div>
    </div>
  );
}
