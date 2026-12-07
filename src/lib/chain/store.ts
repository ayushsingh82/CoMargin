import { create } from "zustand";
import type { Basket as ChainBasket, Market, ProtocolConfig } from "../basket/types";
import type { OracleReading, Settlement, StaleMarket } from "./client";
import { MAX_PRICE_AGE, isDemoMarket } from "./deployment";

export type SettlementState = Settlement | "loading" | "missing";

type ChainState = {
  config: ProtocolConfig | null;
  markets: Market[];
  oracles: Record<string, OracleReading>;
  owner: string | null;
  baskets: ChainBasket[];
  basketsReady: boolean;
  usdc: bigint | null;
  hasUsdcAccount: boolean;
  lamports: number | null;
  busy: Record<string, string>;
  settlements: Record<string, SettlementState>;
  lagging: string[];
};

const walletState = {
  owner: null,
  baskets: [],
  basketsReady: false,
  usdc: null,
  hasUsdcAccount: false,
  lamports: null,
  busy: {},
  settlements: {},
} satisfies Partial<ChainState>;

export const useChain = create<ChainState>(() => ({
  config: null,
  markets: [],
  oracles: {},
  lagging: [],
  ...walletState,
}));

const SETTLEMENTS_KEY = "basket-settlements-v1";

type StoredSettlement = Omit<Settlement, "equity" | "payout" | "reward"> & {
  equity: string;
  payout: string;
  reward: string;
};

function readSettlements(): Record<string, Settlement> {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTLEMENTS_KEY) ?? "{}") as Record<string, StoredSettlement>;
    return Object.fromEntries(
      Object.entries(stored).map(([address, item]) => [
        address,
        { ...item, equity: BigInt(item.equity), payout: BigInt(item.payout), reward: BigInt(item.reward) },
      ]),
    );
  } catch {
    return {};
  }
}

function storeSettlement(address: string, settlement: Settlement) {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTLEMENTS_KEY) ?? "{}") as Record<string, StoredSettlement>;
    stored[address] = {
      ...settlement,
      equity: settlement.equity.toString(),
      payout: settlement.payout.toString(),
      reward: settlement.reward.toString(),
    };
    localStorage.setItem(SETTLEMENTS_KEY, JSON.stringify(stored));
  } catch {}
}

export function resetWallet(owner: string | null) {
  if (owner == null || owner === useChain.getState().owner) return;
  useChain.setState({ ...walletState, owner, settlements: readSettlements() });
}

export function setLagging(channel: string, lagging: boolean) {
  const current = useChain.getState().lagging;
  if (current.includes(channel) === lagging) return;
  useChain.setState({ lagging: lagging ? [...current, channel] : current.filter((item) => item !== channel) });
}

export const useReconnecting = () => useChain((state) => state.lagging.length > 0);

export function setBusy(key: string, label: string | null) {
  useChain.setState((state) => {
    const busy = { ...state.busy };
    if (label) busy[key] = label;
    else delete busy[key];
    return { busy };
  });
}

export const STALE_AFTER = MAX_PRICE_AGE - 5;

export function oracleAge(reading: OracleReading | undefined, now: number) {
  if (!reading) return null;
  return Math.max(0, Math.floor(now / 1000) - reading.publishTime);
}

export function staleMarkets(symbols: string[], oracles: Record<string, OracleReading>, now: number): StaleMarket[] {
  return symbols
    .filter((symbol) => {
      const age = oracleAge(oracles[symbol], now);
      return age == null || age > STALE_AFTER;
    })
    .map((symbol) => ({ symbol, demo: isDemoMarket(symbol) }));
}

export const currentStale = (symbols: string[]) => () =>
  staleMarkets(symbols, useChain.getState().oracles, Date.now());

export const sortBaskets = (baskets: ChainBasket[]) =>
  [...baskets].sort(
    (left, right) => right.openedAt - left.openedAt || (left.address < right.address ? -1 : 1),
  );

export function upsertBaskets(incoming: ChainBasket[]) {
  useChain.setState((state) => ({
    baskets: sortBaskets([
      ...incoming,
      ...state.baskets.filter((basket) => !incoming.some((item) => item.address === basket.address)),
    ]),
  }));
}

export function saveSettlement(address: string, settlement: SettlementState) {
  if (typeof settlement === "object") storeSettlement(address, settlement);
  useChain.setState((state) => ({ settlements: { ...state.settlements, [address]: settlement } }));
}
