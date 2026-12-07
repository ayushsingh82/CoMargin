"use client";

import type { ReactNode } from "react";
import { PairIcon, TokenIcon } from "@/components/ui/token-icon";
import { MAX_PRICE_AGE, isDemoMarket } from "@/lib/chain/deployment";
import { STALE_AFTER, oracleAge, useChain } from "@/lib/chain/store";
import { formatAge, formatCompactUsd, formatPct, formatPrice } from "@/lib/format";
import { change24h, useQuote } from "@/lib/market/store";
import { useUi } from "@/lib/trade/ui-store";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { legColor, useFocusedBasket } from "./use-active";

function Stat({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col justify-center", className)}>
      <span className="text-[10px] text-faint">{label}</span>
      <span className="font-mono text-[12px] tabular">{children}</span>
    </div>
  );
}

function useOracle(symbol: string) {
  const reading = useChain((state) => state.oracles[symbol]);
  const now = useNow();
  const age = now ? oracleAge(reading, now) : null;
  return { reading, age, stale: age != null && age > STALE_AFTER };
}

function OracleAge({ symbol, label }: { symbol: string; label: string }) {
  const { age, stale } = useOracle(symbol);
  return (
    <Stat label={label}>
      <span className={cn(stale ? "text-warning" : "text-foreground")}>
        {age == null ? "-" : `${formatAge(age)} ago`}
      </span>
    </Stat>
  );
}

function OnChainPrice({ symbol }: { symbol: string }) {
  const { reading, age, stale } = useOracle(symbol);
  return (
    <Stat label="On-chain price">
      <span
        className={cn(stale ? "text-warning" : "text-foreground")}
        title={stale ? `${symbol} trades wait for an on-chain price under ${formatAge(MAX_PRICE_AGE)} old.` : undefined}
      >
        {reading && age != null ? `$${formatPrice(reading.price)} · ${formatAge(age)}` : "-"}
      </span>
    </Stat>
  );
}

function DemoStatus({ symbol }: { symbol: string }) {
  const { stale } = useOracle(symbol);
  return (
    <Stat label="Oracle">
      <span
        className={cn(stale ? "text-warning" : "text-foreground")}
        title={stale ? `The team sets ${symbol}'s price on chain. Trading pauses until it posts a new one.` : undefined}
      >
        {stale ? "Paused" : "Demo price"}
      </span>
    </Stat>
  );
}

function LegStats({ symbol, index }: { symbol: string; index: number }) {
  const quote = useQuote(symbol);
  const change = change24h(quote);
  const demo = isDemoMarket(symbol);
  return (
    <div className="flex shrink-0 items-center gap-5 px-4">
      <div className="flex items-center gap-2.5">
        <span className="h-7 w-0.5 rounded-full" style={{ background: legColor(index) }} />
        <TokenIcon symbol={symbol} size={22} />
        <div className="leading-tight">
          <p className="text-[11px] text-muted-foreground">{symbol.includes("/") ? symbol : `${symbol}-PERP`}</p>
          {quote ? (
            <p
              key={quote.updatedAt}
              className={cn(
                "-mx-0.5 rounded px-0.5 font-mono text-[15px] font-semibold tabular",
                quote.direction > 0 && "animate-flash-up text-long",
                quote.direction < 0 && "animate-flash-down text-short",
              )}
            >
              ${formatPrice(quote.price)}
            </p>
          ) : (
            <span className="skeleton mt-1 block h-4 w-20 rounded" />
          )}
        </div>
      </div>
      {demo ? (
        <>
          <DemoStatus symbol={symbol} />
          <OracleAge symbol={symbol} label="Last set" />
        </>
      ) : (
        <>
          <Stat label="24h change">
            <span className={cn(change == null ? "text-faint" : change >= 0 ? "text-long" : "text-short")}>
              {formatPct(change)}
            </span>
          </Stat>
          <Stat label="24h high" className="hidden md:flex">${formatPrice(quote?.high24h)}</Stat>
          <Stat label="24h low" className="hidden md:flex">${formatPrice(quote?.low24h)}</Stat>
          <div className="hidden xl:flex">
            <OnChainPrice symbol={symbol} />
          </div>
          <Stat label="24h volume" className="hidden 2xl:flex">{formatCompactUsd(quote?.volume24h)}</Stat>
        </>
      )}
    </div>
  );
}

export function MarketBar() {
  const basket = useFocusedBasket();
  const draftSymbols = useUi((state) => state.draft.symbols);
  const draftSide = useUi((state) => state.draft.side);
  const symbols = basket ? basket.legs.map((leg) => leg.symbol) : draftSymbols;
  const pair = basket ? basket.symbols : draftSymbols;
  const side = basket ? basket.side : draftSide;

  return (
    <div className="scrollbar-none flex h-14 shrink-0 items-stretch overflow-x-auto bg-surface">
      <div className="flex shrink-0 items-center gap-3 border-r border-border pl-3 pr-4 sm:pl-4">
        <PairIcon symbols={pair} size={26} />
        <div className="leading-tight">
          <p className="text-[14px] font-semibold tracking-[-0.01em]">{pair.join(" + ")}</p>
          <p className="text-[11px] text-muted-foreground">
            <span className={side === "long" ? "text-long" : "text-short"}>{side === "long" ? "Long" : "Short"}</span>
            {" basket · 3x · "}
            {basket ? "open" : "new order"}
          </p>
        </div>
      </div>
      {symbols.map((symbol, index) => (
        <div key={`${symbol}-${index}`} className={cn("flex", index > 0 && "border-l border-border")}>
          <LegStats symbol={symbol} index={index} />
        </div>
      ))}
    </div>
  );
}
