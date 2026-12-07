import { BY_COINBASE, BY_PYTH_ID, TOKEN_MAP } from "@/lib/tokens";
import type { QuotePatch } from "./store";

export type Tick = QuotePatch & { symbol: string };

export type FeedHandle = {
  stop: () => void;
};

const COINBASE_WS = "wss://ws-feed.exchange.coinbase.com";
const COINBASE_REST = "https://api.exchange.coinbase.com";
const SILENT_MS = 10_000;

type CoinbaseTicker = {
  type: string;
  product_id: string;
  price: string;
  open_24h?: string;
  high_24h?: string;
  low_24h?: string;
  volume_24h?: string;
  time?: string;
};

const toNumber = (value: string | undefined) => {
  if (value == null) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

export function connectCoinbase(
  symbols: string[],
  onTick: (tick: Tick) => void,
  onStatus: (open: boolean) => void,
): FeedHandle {
  const products = symbols
    .map((symbol) => TOKEN_MAP[symbol]?.coinbase)
    .filter((product): product is string => Boolean(product));
  if (products.length === 0) return { stop: () => {} };
  let socket: WebSocket | null = null;
  let stopped = false;
  let attempts = 0;
  let heard = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    const current = new WebSocket(COINBASE_WS);
    socket = current;
    heard = Date.now();
    current.onopen = () => {
      attempts = 0;
      current.send(
        JSON.stringify({ type: "subscribe", product_ids: products, channels: ["ticker", "heartbeat"] }),
      );
      onStatus(true);
    };
    current.onmessage = (event) => {
      heard = Date.now();
      let message: CoinbaseTicker;
      try {
        message = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (message.type !== "ticker") return;
      const symbol = BY_COINBASE[message.product_id];
      const price = toNumber(message.price);
      if (!symbol || price == null) return;
      const volume = toNumber(message.volume_24h);
      onTick({
        symbol,
        price,
        open24h: toNumber(message.open_24h),
        high24h: toNumber(message.high_24h),
        low24h: toNumber(message.low_24h),
        volume24h: volume != null ? volume * price : undefined,
        updatedAt: message.time ? Date.parse(message.time) : Date.now(),
      });
    };
    current.onclose = () => {
      if (stopped || socket !== current) return;
      onStatus(false);
      attempts += 1;
      timer = setTimeout(open, Math.min(15_000, 600 * 2 ** attempts));
    };
    current.onerror = () => current.close();
  };

  const watchdog = setInterval(() => {
    if (stopped || socket?.readyState !== WebSocket.OPEN || Date.now() - heard < SILENT_MS) return;
    const dead = socket;
    socket = null;
    dead.close();
    onStatus(false);
    open();
  }, 2_500);

  timer = setTimeout(open, 0);

  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(watchdog);
      socket?.close();
    },
  };
}

type HermesUpdate = {
  parsed?: {
    id: string;
    price: { price: string; conf: string; expo: number; publish_time: number };
  }[];
};

export function connectPyth(
  symbols: string[],
  onTick: (tick: Tick) => void,
  onStatus: (open: boolean) => void,
): FeedHandle & { ready: Promise<boolean> } {
  const ids = symbols
    .map((symbol) => TOKEN_MAP[symbol]?.pythId)
    .filter((id): id is string => Boolean(id));
  const query = ids.map((id) => `ids=${id}`).join("&");
  let controller = new AbortController();
  let stopped = false;
  let heard = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settle: (ok: boolean) => void = () => {};
  const ready = new Promise<boolean>((resolve) => {
    settle = resolve;
  });

  const handle = (chunk: string) => {
    for (const line of chunk.split("\n")) {
      if (!line.startsWith("data:")) continue;
      let update: HermesUpdate;
      try {
        update = JSON.parse(line.slice(5).trim());
      } catch {
        continue;
      }
      for (const feed of update.parsed ?? []) {
        const symbol = BY_PYTH_ID[feed.id.replace(/^0x/, "")];
        const price = Number(feed.price.price) * 10 ** feed.price.expo;
        if (!symbol || !Number.isFinite(price)) continue;
        onTick({ symbol, price, updatedAt: feed.price.publish_time * 1000 });
      }
    }
  };

  const run = async (first: boolean) => {
    controller = new AbortController();
    let response: Response | null = null;
    try {
      response = await fetch(`/api/pyth/stream?${query}`, {
        signal: controller.signal,
        cache: "no-store",
      });
    } catch {
      response = null;
    }
    if (!response?.ok || !response.body) {
      if (first) {
        settle(false);
        return;
      }
      if (stopped) return;
      onStatus(false);
      timer = setTimeout(() => run(false), 3_000);
      return;
    }
    if (first) settle(true);
    if (stopped) return;
    onStatus(true);
    heard = Date.now();

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      while (!stopped) {
        const { value, done } = await reader.read();
        if (done) break;
        heard = Date.now();
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary >= 0) {
          handle(buffer.slice(0, boundary));
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }
      }
    } catch {}
    if (stopped) return;
    onStatus(false);
    timer = setTimeout(() => run(false), 1_500);
  };

  const watchdog = setInterval(() => {
    if (heard && Date.now() - heard > SILENT_MS) {
      heard = 0;
      controller.abort();
    }
  }, 2_500);

  run(true);

  return {
    ready,
    stop: () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(watchdog);
      controller.abort();
    },
  };
}

type CoinbaseStats = {
  open: string;
  high: string;
  low: string;
  volume: string;
  last: string;
};

export async function fetchDailyStats(symbol: string, signal?: AbortSignal): Promise<Tick | null> {
  const product = TOKEN_MAP[symbol]?.coinbase;
  if (!product) return null;
  const response = await fetch(`${COINBASE_REST}/products/${product}/stats`, { signal });
  if (!response.ok) return null;
  const stats: CoinbaseStats = await response.json();
  const last = toNumber(stats.last);
  const volume = toNumber(stats.volume);
  return {
    symbol,
    price: last,
    open24h: toNumber(stats.open),
    high24h: toNumber(stats.high),
    low24h: toNumber(stats.low),
    volume24h: volume != null && last != null ? volume * last : undefined,
  };
}

export type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
};

export const TIMEFRAMES = [
  { label: "1m", seconds: 60 },
  { label: "5m", seconds: 300 },
  { label: "15m", seconds: 900 },
  { label: "1h", seconds: 3600 },
  { label: "6h", seconds: 21600 },
  { label: "1D", seconds: 86400 },
] as const;

export async function fetchCandles(
  symbol: string,
  granularity: number,
  signal?: AbortSignal,
): Promise<Candle[]> {
  const product = TOKEN_MAP[symbol]?.coinbase;
  if (!product) throw new Error(`No market for ${symbol}`);
  const response = await fetch(
    `${COINBASE_REST}/products/${product}/candles?granularity=${granularity}`,
    { signal },
  );
  if (!response.ok) throw new Error(`Candles request failed with ${response.status}`);
  const rows: [number, number, number, number, number, number][] = await response.json();
  return rows
    .map(([time, low, high, open, close]) => ({ time, open, high, low, close }))
    .sort((a, b) => a.time - b.time);
}
