import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  basketMetrics,
  legPnl,
  planLegs,
  type BasketSnapshot,
  type Side,
} from "@/lib/basketMath";
import { TOKEN_MAP, appSymbol } from "@/lib/tokens";

export type Leg = {
  symbol: string;
  entry: number;
  size: number;
  marginShare: number;
  tp: number | null;
  sl: number | null;
};

export type Basket = {
  id: string;
  symbols: string[];
  side: Side;
  margin: number;
  deposited: number;
  realized: number;
  legs: Leg[];
  openedAt: number;
  tpPnl: number | null;
  slPnl: number | null;
};

export type ActivityKind = "open" | "close" | "partial" | "liquidation" | "tp" | "sl";

export type Activity = {
  id: string;
  basketId: string;
  kind: ActivityKind;
  side: Side;
  symbols: string[];
  detail: string;
  pnl: number | null;
  amount: number;
  at: number;
};

export type OpenBasketInput = {
  side: Side;
  symbols: string[];
  margin: number;
  weights: number[];
  prices: number[];
  tpPnl: number | null;
  slPnl: number | null;
  legTp: (number | null)[];
  legSl: (number | null)[];
};

export type Prices = Record<string, number>;

export const STARTING_BALANCE = 10_000;

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function snapshotOf(basket: Basket, prices: Prices): BasketSnapshot | null {
  const legs = [];
  for (const leg of basket.legs) {
    const price = prices[leg.symbol];
    if (price == null) return null;
    legs.push({ entry: leg.entry, size: leg.size, price });
  }
  return { side: basket.side, margin: basket.margin, legs };
}

type TradeState = {
  balance: number;
  baskets: Basket[];
  activity: Activity[];
  openBasket: (input: OpenBasketInput) => Basket;
  closeBasket: (id: string, prices: Prices, kind?: "close" | "tp" | "sl") => number | null;
  closeLeg: (
    id: string,
    symbol: string,
    fraction: number,
    prices: Prices,
    kind?: "partial" | "tp" | "sl",
  ) => number | null;
  liquidate: (id: string) => void;
  setBasketTriggers: (id: string, tpPnl: number | null, slPnl: number | null) => void;
  setLegTriggers: (id: string, symbol: string, tp: number | null, sl: number | null) => void;
  reset: () => void;
};

const record = (
  basket: Basket,
  kind: ActivityKind,
  detail: string,
  amount: number,
  pnl: number | null,
): Activity => ({
  id: newId(),
  basketId: basket.id,
  kind,
  side: basket.side,
  symbols: basket.symbols,
  detail,
  amount,
  pnl,
  at: Date.now(),
});

export const useTrade = create<TradeState>()(
  persist(
    (set, get) => ({
      balance: STARTING_BALANCE,
      baskets: [],
      activity: [],

      openBasket: (input) => {
        const plan = planLegs(input.margin, input.weights, input.prices);
        const basket: Basket = {
          id: newId(),
          symbols: [...input.symbols],
          side: input.side,
          margin: input.margin,
          deposited: input.margin,
          realized: 0,
          openedAt: Date.now(),
          tpPnl: input.tpPnl,
          slPnl: input.slPnl,
          legs: plan.map((leg, index) => ({
            symbol: input.symbols[index],
            entry: leg.entry,
            size: leg.size,
            marginShare: leg.margin,
            tp: input.legTp[index] ?? null,
            sl: input.legSl[index] ?? null,
          })),
        };
        set((state) => ({
          balance: state.balance - input.margin,
          baskets: [basket, ...state.baskets],
          activity: [record(basket, "open", "Opened basket", input.margin, null), ...state.activity].slice(0, 100),
        }));
        return basket;
      },

      closeBasket: (id, prices, kind = "close") => {
        const basket = get().baskets.find((item) => item.id === id);
        if (!basket) return null;
        const snapshot = snapshotOf(basket, prices);
        if (!snapshot) return null;
        const returned = Math.max(0, basketMetrics(snapshot).equity);
        const pnl = returned - basket.deposited;
        const detail =
          kind === "tp" ? "Basket take profit" : kind === "sl" ? "Basket stop loss" : "Closed basket";
        set((state) => ({
          balance: state.balance + returned,
          baskets: state.baskets.filter((item) => item.id !== id),
          activity: [record(basket, kind, detail, returned, pnl), ...state.activity].slice(0, 100),
        }));
        return pnl;
      },

      closeLeg: (id, symbol, fraction, prices, kind = "partial") => {
        const basket = get().baskets.find((item) => item.id === id);
        const leg = basket?.legs.find((item) => item.symbol === symbol);
        const price = prices[symbol];
        if (!basket || !leg || price == null) return null;
        const share = Math.min(1, Math.max(0, fraction));
        const realized = share * legPnl(basket.side, { ...leg, price });
        const remaining = basket.legs
          .map((item) =>
            item.symbol === symbol
              ? {
                  ...item,
                  size: item.size * (1 - share),
                  marginShare: item.marginShare * (1 - share),
                  tp: share >= 0.999 ? null : item.tp,
                  sl: share >= 0.999 ? null : item.sl,
                }
              : item,
          )
          .filter((item) => item.size > 1e-12 && !(item.symbol === symbol && share >= 0.999));
        const updated: Basket = {
          ...basket,
          margin: basket.margin + realized,
          realized: basket.realized + realized,
          legs: remaining,
        };
        const label =
          kind === "tp"
            ? `${symbol} take profit`
            : kind === "sl"
              ? `${symbol} stop loss`
              : share >= 0.999
                ? `Closed ${symbol} leg`
                : `Closed ${Math.round(share * 100)}% of ${symbol}`;

        if (remaining.length === 0) {
          const returned = Math.max(0, updated.margin);
          set((state) => ({
            balance: state.balance + returned,
            baskets: state.baskets.filter((item) => item.id !== id),
            activity: [
              record(basket, kind, `${label}, basket closed`, returned, returned - basket.deposited),
              ...state.activity,
            ].slice(0, 100),
          }));
          return realized;
        }

        set((state) => ({
          baskets: state.baskets.map((item) => (item.id === id ? updated : item)),
          activity: [record(basket, kind, label, Math.abs(realized), realized), ...state.activity].slice(0, 100),
        }));
        return realized;
      },

      liquidate: (id) => {
        const basket = get().baskets.find((item) => item.id === id);
        if (!basket) return;
        set((state) => ({
          baskets: state.baskets.filter((item) => item.id !== id),
          activity: [
            record(basket, "liquidation", "Liquidated by keeper", 0, -basket.deposited),
            ...state.activity,
          ].slice(0, 100),
        }));
      },

      setBasketTriggers: (id, tpPnl, slPnl) =>
        set((state) => ({
          baskets: state.baskets.map((item) => (item.id === id ? { ...item, tpPnl, slPnl } : item)),
        })),

      setLegTriggers: (id, symbol, tp, sl) =>
        set((state) => ({
          baskets: state.baskets.map((item) =>
            item.id === id
              ? {
                  ...item,
                  legs: item.legs.map((leg) => (leg.symbol === symbol ? { ...leg, tp, sl } : leg)),
                }
              : item,
          ),
        })),

      reset: () => set({ balance: STARTING_BALANCE, baskets: [], activity: [] }),
    }),
    {
      name: "basket-trade-v1",
      version: 3,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      migrate: (persisted) => {
        const saved = (persisted ?? {}) as Partial<Pick<TradeState, "balance" | "activity">> & {
          baskets?: (Omit<Basket, "symbols"> & { symbols?: string[] })[];
        };
        const listed = (symbols: string[]) => symbols.every((symbol) => symbol in TOKEN_MAP);
        const all: Basket[] = (saved.baskets ?? []).map((basket) => ({
          ...basket,
          legs: basket.legs.map((leg) => ({ ...leg, symbol: appSymbol(leg.symbol) })),
          symbols: (basket.symbols ?? basket.legs.map((leg) => leg.symbol)).map(appSymbol),
        }));
        const baskets = all.filter((basket) => listed(basket.legs.map((leg) => leg.symbol)));
        const refund = all
          .filter((basket) => !baskets.includes(basket))
          .reduce((total, basket) => total + Math.max(0, basket.margin), 0);
        return {
          balance: (saved.balance ?? STARTING_BALANCE) + refund,
          baskets,
          activity: (saved.activity ?? [])
            .map((item) => ({ ...item, symbols: item.symbols.map(appSymbol), detail: item.detail.replace(/[A-Z]+-D\b/g, appSymbol) }))
            .filter((item) => listed(item.symbols)),
        };
      },
      partialize: (state) => ({
        balance: state.balance,
        baskets: state.baskets,
        activity: state.activity,
      }),
    },
  ),
);
