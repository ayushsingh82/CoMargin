"use client";

import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type AutoscaleInfo,
  type CandlestickData,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTheme } from "@/components/theme/theme";
import { fetchMockHistory, stepCandles, type OracleReading, type PricePoint } from "@/lib/chain/client";
import { MARKET_BY_SYMBOL, isDemoMarket } from "@/lib/chain/deployment";
import { useChain } from "@/lib/chain/store";
import { formatPct, formatPrice, priceDecimals } from "@/lib/format";
import { fetchCandles, type Candle } from "@/lib/market/feeds";
import { useMarket } from "@/lib/market/store";
import { site } from "@/lib/site";
import { TOKEN_MAP } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export type LineTone = "long" | "short" | "warning" | "muted" | "primary";

const onChainOnly = (symbol: string) => isDemoMarket(symbol) || !TOKEN_MAP[symbol]?.coinbase;

async function loadCandles(symbol: string, granularity: number, signal: AbortSignal): Promise<Candle[]> {
  if (!onChainOnly(symbol)) return fetchCandles(symbol, granularity, signal);
  const points = isDemoMarket(symbol)
    ? await fetchMockHistory(MARKET_BY_SYMBOL[symbol].oracle).catch((): PricePoint[] => [])
    : [];
  const reading = useChain.getState().oracles[symbol];
  if (reading) points.push({ time: reading.publishTime, price: reading.price });
  if (points.length === 0) throw new Error(`No price history for ${symbol}`);
  return stepCandles(points, granularity, Math.floor(Date.now() / 1000));
}

function onFirstReading(symbol: string, run: (reading: OracleReading) => void) {
  const current = useChain.getState().oracles[symbol];
  if (current) {
    run(current);
    return () => {};
  }
  const unsubscribe = useChain.subscribe((state) => {
    const reading = state.oracles[symbol];
    if (!reading) return;
    unsubscribe();
    run(reading);
  });
  return unsubscribe;
}

export type ChartLine = {
  id: string;
  price: number;
  tone: LineTone;
  title: string;
  style?: "solid" | "dashed" | "dotted";
};

const VISIBLE_BARS = 110;

const lineStyles = {
  solid: LineStyle.Solid,
  dashed: LineStyle.Dashed,
  dotted: LineStyle.Dotted,
} as const;

function readPalette() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    text: read("--muted-foreground"),
    grid: read("--chart-grid"),
    border: read("--border-strong"),
    long: read("--long"),
    short: read("--short"),
    warning: read("--warning"),
    muted: read("--muted-foreground"),
    primary: read("--primary"),
    font: read("--font-geist-mono") || "ui-monospace, monospace",
  };
}

function inkFor(color: string) {
  const hex = color.replace("#", "");
  if (hex.length !== 6) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.55 ? "#0b0b0d" : "#ffffff";
}

export function PriceChart({
  symbol,
  granularity,
  lines,
  fitLines,
  className,
}: {
  symbol: string;
  granularity: number;
  lines: ChartLine[];
  fitLines: boolean;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const extentRef = useRef<[number, number] | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const priceLinesRef = useRef(new Map<string, IPriceLine>());
  const lastRef = useRef<Candle | null>(null);
  const { resolvedTheme } = useTheme();
  const [status, setStatus] = useState<{ key: string; state: "ready" | "error" } | null>(null);
  const [hover, setHover] = useState<Candle | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${symbol}:${granularity}:${attempt}`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        fontSize: 11,
        // No TradingView logo on the chart; attribution is the text link rendered below.
        attributionLogo: false,
      },
      grid: { vertLines: { visible: false } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.14, bottom: 0.1 } },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 6,
      },
    });
    const series = chart.addSeries(CandlestickSeries, {
      borderVisible: false,
      priceLineStyle: LineStyle.Dotted,
      autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
        const base = original();
        const extent = extentRef.current;
        if (!base?.priceRange || !extent) return base;
        return {
          priceRange: {
            minValue: Math.min(base.priceRange.minValue, extent[0]),
            maxValue: Math.max(base.priceRange.maxValue, extent[1]),
          },
          margins: base.margins,
        };
      },
    });
    chart.subscribeCrosshairMove((param) => {
      const data =
        param.time != null ? (param.seriesData.get(series) as CandlestickData | undefined) : undefined;
      if (data && typeof data.open === "number") {
        setHover({
          time: Number(param.time),
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
        });
      } else {
        setHover(null);
      }
    });
    chartRef.current = chart;
    seriesRef.current = series;
    const priceLines = priceLinesRef.current;

    return () => {
      priceLines.clear();
      chartRef.current = null;
      seriesRef.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    const palette = readPalette();
    chart.applyOptions({
      layout: { textColor: palette.text, fontFamily: palette.font },
      grid: { horzLines: { color: palette.grid } },
      crosshair: {
        vertLine: { color: palette.border, labelBackgroundColor: palette.text },
        horzLine: { color: palette.border, labelBackgroundColor: palette.text },
      },
    });
    series.applyOptions({
      upColor: palette.long,
      downColor: palette.short,
      wickUpColor: palette.long,
      wickDownColor: palette.short,
    });
  }, [resolvedTheme]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    const controller = new AbortController();
    const requestKey = `${symbol}:${granularity}:${attempt}`;
    let shown = false;
    lastRef.current = null;
    series.setData([]);

    const show = (candles: Candle[]) => {
      if (controller.signal.aborted) return;
      shown = true;
      const live = useMarket.getState().quotes[symbol];
      const last = candles.at(-1);
      if (last && live?.updatedAt) {
        const bucket = Math.floor(live.updatedAt / 1000 / granularity) * granularity;
        if (bucket === last.time) {
          last.close = live.price;
          last.high = Math.max(last.high, live.price);
          last.low = Math.min(last.low, live.price);
        }
      }
      series.setData(candles.map((candle) => ({ ...candle, time: candle.time as UTCTimestamp })));
      const precision = priceDecimals(last?.close ?? 1);
      series.applyOptions({
        priceFormat: { type: "price", precision, minMove: 1 / 10 ** precision },
      });
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, candles.length - VISIBLE_BARS),
        to: candles.length + 5,
      });
      lastRef.current = last ? { ...last } : null;
      setStatus({ key: requestKey, state: "ready" });
    };

    const early = onChainOnly(symbol)
      ? onFirstReading(symbol, (reading) => {
          if (shown) return;
          show(
            stepCandles(
              [{ time: reading.publishTime, price: reading.price }],
              granularity,
              Math.floor(Date.now() / 1000),
            ),
          );
        })
      : null;

    loadCandles(symbol, granularity, controller.signal)
      .then(show)
      .catch(() => {
        if (controller.signal.aborted || shown) return;
        setStatus({ key: requestKey, state: "error" });
      });

    return () => {
      controller.abort();
      early?.();
    };
  }, [symbol, granularity, attempt]);

  useEffect(() => {
    return useMarket.subscribe((state, previous) => {
      const quote = state.quotes[symbol];
      if (!quote || quote === previous.quotes[symbol] || !quote.updatedAt) return;
      const last = lastRef.current;
      const series = seriesRef.current;
      if (!last || !series) return;
      const time = Math.floor(quote.updatedAt / 1000 / granularity) * granularity;
      if (time < last.time) return;
      const next: Candle =
        time === last.time
          ? {
              ...last,
              high: Math.max(last.high, quote.price),
              low: Math.min(last.low, quote.price),
              close: quote.price,
            }
          : {
              time,
              open: last.close,
              high: Math.max(last.close, quote.price),
              low: Math.min(last.close, quote.price),
              close: quote.price,
            };
      lastRef.current = next;
      series.update({ ...next, time: next.time as UTCTimestamp });
    });
  }, [symbol, granularity]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const palette = readPalette();
    const existing = priceLinesRef.current;
    const seen = new Set<string>();

    for (const line of lines) {
      if (!Number.isFinite(line.price) || line.price <= 0) continue;
      seen.add(line.id);
      const color = palette[line.tone];
      const options = {
        price: line.price,
        color,
        lineWidth: 1 as const,
        lineStyle: lineStyles[line.style ?? "dashed"],
        axisLabelVisible: true,
        axisLabelColor: color,
        axisLabelTextColor: inkFor(color),
        title: line.title,
      };
      const current = existing.get(line.id);
      if (current) current.applyOptions(options);
      else existing.set(line.id, series.createPriceLine(options));
    }

    for (const [id, priceLine] of existing) {
      if (seen.has(id)) continue;
      series.removePriceLine(priceLine);
      existing.delete(id);
    }

    const prices = lines.map((line) => line.price).filter((price) => Number.isFinite(price) && price > 0);
    const next: [number, number] | null =
      fitLines && prices.length > 0 ? [Math.min(...prices), Math.max(...prices)] : null;
    const previous = extentRef.current;
    const changed =
      (next == null) !== (previous == null) ||
      (next != null &&
        previous != null &&
        (Math.abs(next[0] - previous[0]) > next[0] * 0.002 || Math.abs(next[1] - previous[1]) > next[1] * 0.002));
    extentRef.current = next;
    if (changed) chartRef.current?.priceScale("right").applyOptions({ autoScale: true });
  }, [lines, fitLines, resolvedTheme]);

  const loading = status?.key !== key;
  const failed = !loading && status?.state === "error";
  const change = hover ? hover.close / hover.open - 1 : null;

  return (
    <div className={cn("relative min-h-0", className)}>
      <div ref={containerRef} className="absolute inset-y-0 left-4 right-0 sm:left-5" />
      <a
        href={site.tradingView}
        target="_blank"
        rel="noreferrer"
        className="absolute bottom-8 left-4 z-10 sm:left-5 rounded bg-surface px-1 font-mono text-[9px] text-muted-foreground/60 hover:text-muted-foreground"
      >
        Charts by TradingView
      </a>
      {hover && (
        <div className="pointer-events-none absolute left-4 top-1 z-10 sm:left-5 flex gap-2.5 font-mono text-[10px] text-muted-foreground">
          <span>O <span className="text-foreground">{formatPrice(hover.open)}</span></span>
          <span>H <span className="text-foreground">{formatPrice(hover.high)}</span></span>
          <span>L <span className="text-foreground">{formatPrice(hover.low)}</span></span>
          <span>C <span className="text-foreground">{formatPrice(hover.close)}</span></span>
          <span className={cn(change != null && change >= 0 ? "text-long" : "text-short")}>{formatPct(change)}</span>
        </div>
      )}
      {loading && (
        <div className="absolute inset-3 grid place-items-center">
          <div className="skeleton absolute inset-0 rounded-lg opacity-60" />
          <span className="relative font-mono text-[11px] text-muted-foreground">Loading {symbol} candles</span>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="text-[13px] text-muted-foreground">Couldn’t load {symbol} candles.</p>
            <button
              type="button"
              onClick={() => setAttempt((value) => value + 1)}
              className="press inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md bg-surface-2 px-2.5 text-[12px] hover:bg-surface-hover"
            >
              <RotateCcw className="size-3.5" />
              Retry
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
