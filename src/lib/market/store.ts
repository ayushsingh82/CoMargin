import { create } from "zustand";

export type Quote = {
  price: number;
  open24h: number | null;
  high24h: number | null;
  low24h: number | null;
  volume24h: number | null;
  updatedAt: number;
  direction: 1 | -1 | 0;
};

export type QuotePatch = Partial<Omit<Quote, "direction">>;

export type FeedSource = "connecting" | "pyth" | "coinbase" | "offline";

type MarketState = {
  quotes: Record<string, Quote>;
  source: FeedSource;
  apply: (patches: Record<string, QuotePatch>) => void;
  setSource: (source: FeedSource) => void;
};

export const useMarket = create<MarketState>((set) => ({
  quotes: {},
  source: "connecting",
  apply: (patches) =>
    set((state) => {
      const quotes = { ...state.quotes };
      for (const [symbol, patch] of Object.entries(patches)) {
        const previous = quotes[symbol];
        const price = patch.price ?? previous?.price;
        if (price == null || !Number.isFinite(price)) continue;
        const direction: Quote["direction"] =
          previous && patch.price != null
            ? patch.price > previous.price
              ? 1
              : patch.price < previous.price
                ? -1
                : previous.direction
            : (previous?.direction ?? 0);
        quotes[symbol] = {
          price,
          open24h: patch.open24h ?? previous?.open24h ?? null,
          high24h: patch.high24h ?? previous?.high24h ?? null,
          low24h: patch.low24h ?? previous?.low24h ?? null,
          volume24h: patch.volume24h ?? previous?.volume24h ?? null,
          updatedAt: patch.updatedAt ?? previous?.updatedAt ?? 0,
          direction,
        };
      }
      return { quotes };
    }),
  setSource: (source) => set({ source }),
}));

export function useQuote(symbol: string) {
  return useMarket((state) => state.quotes[symbol]);
}

export function usePrice(symbol: string) {
  return useMarket((state) => state.quotes[symbol]?.price ?? null);
}

export function priceMap(quotes: Record<string, Quote>) {
  const prices: Record<string, number> = {};
  for (const [symbol, quote] of Object.entries(quotes)) prices[symbol] = quote.price;
  return prices;
}

export function change24h(quote: Quote | undefined) {
  if (!quote?.open24h) return null;
  return quote.price / quote.open24h - 1;
}
