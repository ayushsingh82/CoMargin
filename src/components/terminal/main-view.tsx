"use client";

import { CandlestickChart, Scale, ScanLine, X } from "lucide-react";
import type { ReactNode } from "react";
import { ScenarioCompare, type ScenarioPreset } from "@/components/shared/scenario-compare";
import { PairIcon, TokenIcon } from "@/components/ui/token-icon";
import { Segmented } from "@/components/ui/segmented";
import {
  isolatedLiquidationPrice,
  legLiquidationPrice,
  sideSign,
  type Side,
} from "@/lib/basketMath";
import { formatPct, formatPrice } from "@/lib/format";
import { TIMEFRAMES } from "@/lib/market/feeds";
import { change24h, priceMap, useMarket, useQuote } from "@/lib/market/store";
import { previewDraft } from "@/lib/trade/preview";
import { snapshotOf, type Basket } from "@/lib/trade/store";
import { useUi, type MainView as View } from "@/lib/trade/ui-store";
import { cn, sum } from "@/lib/utils";
import { PriceChart, type ChartLine } from "./price-chart";
import { legColor, legName, useFocusedBasket } from "./use-active";

type ChartLeg = { symbol: string; lines: ChartLine[] };

function basketLegs(basket: Basket, prices: Record<string, number>): ChartLeg[] {
  const snapshot = snapshotOf(basket, prices);
  return basket.legs.map((leg, index) => {
    const lines: ChartLine[] = [
      { id: "entry", price: leg.entry, tone: "muted", title: "Entry", style: "dashed" },
    ];
    const liq = snapshot ? legLiquidationPrice(snapshot, index) : null;
    if (liq) lines.push({ id: "liq", price: liq, tone: "warning", title: "Liq", style: "dashed" });
    const isolated = isolatedLiquidationPrice(basket.side, leg, leg.marginShare);
    if (isolated) lines.push({ id: "iso", price: isolated, tone: "short", title: "Iso liq", style: "dotted" });
    if (leg.tp) lines.push({ id: "tp", price: leg.tp, tone: "long", title: "TP", style: "dotted" });
    if (leg.sl) lines.push({ id: "sl", price: leg.sl, tone: "short", title: "SL", style: "dotted" });
    return { symbol: leg.symbol, lines };
  });
}

function Legend({ items }: { items: { label: string; className: string; dotted?: boolean }[] }) {
  return (
    <div className="hidden items-center gap-3 text-[10px] text-muted-foreground sm:flex">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              "w-3.5 border-t",
              item.dotted ? "border-dotted" : "border-dashed",
              item.className,
            )}
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function ChartHeader({ symbol, index, focused }: { symbol: string; index: number; focused: boolean }) {
  const quote = useQuote(symbol);
  const change = change24h(quote);
  return (
    <div className="flex h-9 shrink-0 items-center gap-2.5 px-3">
      <span className="size-1.5 rounded-full" style={{ background: legColor(index) }} />
      <TokenIcon symbol={symbol} size={16} />
      <span className="text-[13px] font-semibold">{symbol}</span>
      <span className="text-[11px] text-faint">{legName(index)}</span>
      <span className="font-mono text-[12px] tabular">${formatPrice(quote?.price)}</span>
      <span className={cn("font-mono text-[11px]", change == null ? "text-faint" : change >= 0 ? "text-long" : "text-short")}>
        {formatPct(change)}
      </span>
      <div className="ml-auto">
        <Legend
          items={[
            ...(focused ? [{ label: "Entry", className: "border-muted-foreground" }] : []),
            { label: focused ? "Basket liq" : "Est. basket liq", className: "border-warning" },
            { label: "Isolated liq", className: "border-short", dotted: true },
          ]}
        />
      </div>
    </div>
  );
}

function Charts() {
  const basket = useFocusedBasket();
  const draft = useUi((state) => state.draft);
  const timeframe = useUi((state) => state.timeframe);
  const fitLines = useUi((state) => state.fitLines);
  const quotes = useMarket((state) => state.quotes);
  const prices = priceMap(quotes);

  const legs: ChartLeg[] = basket
    ? basketLegs(basket, prices)
    : previewDraft(draft, prices).legs.map((leg) => {
        const lines: ChartLine[] = [];
        if (leg.basketLiq)
          lines.push({ id: "liq", price: leg.basketLiq, tone: "warning", title: "Est. liq", style: "dashed" });
        if (leg.isolatedLiq)
          lines.push({ id: "iso", price: leg.isolatedLiq, tone: "short", title: "Iso liq", style: "dotted" });
        if (leg.tp) lines.push({ id: "tp", price: leg.tp, tone: "long", title: "TP", style: "dotted" });
        if (leg.sl) lines.push({ id: "sl", price: leg.sl, tone: "short", title: "SL", style: "dotted" });
        return { symbol: leg.symbol, lines };
      });

  return (
    <div
      className={cn(
        "grid min-h-0 flex-1 gap-px bg-gutter",
        legs.length > 1 ? "grid-rows-2 2xl:grid-cols-2 2xl:grid-rows-1" : "grid-rows-1",
      )}
    >
      {legs.map((leg, index) => (
        <div key={`${leg.symbol}-${index}`} className="flex min-h-0 flex-col bg-surface">
          <ChartHeader symbol={leg.symbol} index={index} focused={Boolean(basket)} />
          <PriceChart
            symbol={leg.symbol}
            granularity={timeframe}
            lines={leg.lines}
            fitLines={fitLines}
            className="flex-1"
          />
        </div>
      ))}
    </div>
  );
}

function presetsFor(side: Side, symbols: string[]): ScenarioPreset[] {
  const sign = sideSign(side);
  const [a, b] = symbols;
  const move = (value: number) => `${value > 0 ? "+" : ""}${Math.round(value * 100)}%`;
  if (!b) return [{ label: `${a} ${move(-0.25 * sign)}`, moves: [-0.25 * sign] }];
  return [
    { label: `${b} ${move(-0.4 * sign)}`, moves: [0, -0.4 * sign] },
    { label: `${a} ${move(0.4 * sign)}, ${b} ${move(-0.9 * sign)}`, moves: [0.4 * sign, -0.9 * sign] },
    { label: `Both ${move(-0.3 * sign)}`, moves: [-0.3 * sign, -0.3 * sign] },
  ];
}

function CompareView() {
  const basket = useFocusedBasket();
  const draft = useUi((state) => state.draft);
  const quotes = useMarket((state) => state.quotes);
  const prices = priceMap(quotes);

  if (basket) {
    const total = sum(basket.legs.map((leg) => leg.marginShare));
    const scale = total > 0 ? basket.margin / total : 1;
    const legs = basket.legs.map((leg) => ({
      symbol: leg.symbol,
      entry: leg.entry,
      size: leg.size,
      margin: leg.marginShare * scale,
    }));
    const live = basket.legs.map((leg) => {
      const price = prices[leg.symbol];
      return price ? price / leg.entry - 1 : 0;
    });
    return (
      <CompareFrame
        title="Your basket vs the same trade in isolated margin"
        lede="Entries, sizes and margin come from your open basket. Start from live prices, then drag to stress test."
      >
        <ScenarioCompare
          key={basket.id}
          side={basket.side}
          legs={legs}
          initialMoves={live}
          liveMoves={live}
          presets={presetsFor(basket.side, legs.map((leg) => leg.symbol))}
          dense
        />
      </CompareFrame>
    );
  }

  const preview = previewDraft(draft, prices);
  if (!preview.ready || preview.margin <= 0) {
    return (
      <CompareFrame title="Isolated vs basket" lede="Enter a margin amount in the order panel to compare both modes.">
        <div className="skeleton h-64 rounded-2xl" />
      </CompareFrame>
    );
  }

  const legs = preview.legs.map((leg) => ({
    symbol: leg.symbol,
    entry: leg.price,
    size: leg.size,
    margin: leg.margin,
  }));
  return (
    <CompareFrame
      title="Isolated vs basket for this order"
      lede="Same legs and the same margin you entered. Drag the prices to see where each mode is liquidated."
    >
      <ScenarioCompare
        key={`${draft.side}-${draft.symbols.join("-")}-${preview.margin}-${draft.split}`}
        side={draft.side}
        legs={legs}
        presets={presetsFor(draft.side, draft.symbols)}
        dense
      />
    </CompareFrame>
  );
}

function CompareFrame({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  return (
    <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em]">{title}</h2>
        <p className="mt-1 text-[13px] text-muted-foreground">{lede}</p>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

const viewOptions = [
  {
    value: "charts" as const,
    label: (
      <>
        <CandlestickChart className="size-3.5" />
        Charts
      </>
    ),
  },
  {
    value: "compare" as const,
    label: (
      <>
        <Scale className="size-3.5" />
        Compare
      </>
    ),
  },
];

const timeframeOptions = TIMEFRAMES.map((frame) => ({
  value: String(frame.seconds),
  label: frame.label,
}));

export function MainView({ className }: { className?: string }) {
  const view = useUi((state) => state.view);
  const setView = useUi((state) => state.setView);
  const timeframe = useUi((state) => state.timeframe);
  const setTimeframe = useUi((state) => state.setTimeframe);
  const setFocus = useUi((state) => state.setFocus);
  const fitLines = useUi((state) => state.fitLines);
  const setFitLines = useUi((state) => state.setFitLines);
  const basket = useFocusedBasket();

  return (
    <section className={cn("flex min-h-0 flex-col bg-surface", className)} aria-label="Market view">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-2 sm:px-3">
        <Segmented<View> label="View" size="sm" value={view} onChange={setView} options={viewOptions} />
        {view === "charts" && (
          <Segmented
            label="Timeframe"
            size="sm"
            value={String(timeframe)}
            onChange={(value) => setTimeframe(Number(value))}
            options={timeframeOptions}
            className="scrollbar-none max-w-[52vw] overflow-x-auto sm:max-w-none"
          />
        )}
        {view === "charts" && (
          <button
            type="button"
            aria-pressed={fitLines}
            onClick={() => setFitLines(!fitLines)}
            title="Scale the charts so liquidation, TP and SL lines stay in view"
            className={cn(
              "press hidden h-7 cursor-pointer items-center gap-1.5 rounded-md px-2 text-[11px] font-medium sm:inline-flex",
              fitLines ? "bg-warning/12 text-warning" : "text-muted-foreground hover:bg-surface-hover hover:text-foreground",
            )}
          >
            <ScanLine className="size-3.5" />
            Fit liq lines
          </button>
        )}
        {basket && (
          <div className="ml-auto flex min-w-0 items-center gap-2 rounded-lg bg-primary/10 py-1 pl-2 pr-1 text-[12px] text-primary">
            <PairIcon symbols={basket.legs.map((leg) => leg.symbol)} size={14} />
            <span className="truncate font-medium">
              <span className="hidden sm:inline">Viewing </span>
              {basket.legs.map((leg) => leg.symbol).join(" + ")} {basket.side}
            </span>
            <button
              type="button"
              aria-label="Stop viewing this basket"
              onClick={() => setFocus(null)}
              className="press grid size-5 cursor-pointer place-items-center rounded-md hover:bg-primary/15"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>
      {view === "charts" ? <Charts /> : <CompareView />}
    </section>
  );
}
