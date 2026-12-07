"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { Connection, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { useMemo } from "react";
import { fromNumber, toNumber } from "@/lib/basket/basketMath";
import { basketFromChain } from "@/lib/basket/fromChain";
import type { Basket as ChainBasket } from "@/lib/basket/types";
import { planLegs } from "@/lib/basketMath";
import {
  ChainError,
  basketRef,
  closeBasketInstruction,
  createClient,
  decodeTokenAmount,
  faucetInstruction,
  fetchActivity,
  openBasketInstructions,
  partialCloseInstruction,
  sendInstructions,
  setTpSlInstruction,
  settlementOf,
  usdcAccount,
  type CloseReason,
  type SendTransaction,
} from "@/lib/chain/client";
import { BASKET_TARGET, MARKET_BY_ADDRESS, MARKET_BY_SYMBOL } from "@/lib/chain/deployment";
import {
  currentStale,
  saveSettlement,
  setBusy,
  upsertBaskets,
  useChain,
  type SettlementState,
} from "@/lib/chain/store";
import { priceMap, useMarket } from "@/lib/market/store";
import { useTradeHydrated } from "@/lib/trade/hydration";
import { useTrade, type Activity, type Basket, type OpenBasketInput } from "@/lib/trade/store";
import { useUi } from "@/lib/trade/ui-store";
import { clamp } from "@/lib/utils";

export type AccountMode = "chain" | "demo" | "none";

export function useAccountMode(): AccountMode {
  const { connected, publicKey } = useWallet();
  const demo = useUi((state) => state.demo);
  if (connected && publicKey) return "chain";
  return demo ? "demo" : "none";
}

export const symbolOf = (market: string) => MARKET_BY_ADDRESS[market]?.symbol ?? market.slice(0, 4);

const priceOrNull = (value: bigint) => (value > 0n ? toNumber(value) : null);

export function toUiBasket(basket: ChainBasket): Basket {
  return {
    id: basket.address,
    symbols: basket.legs.map((leg) => symbolOf(leg.market)),
    side: basket.direction,
    margin: toNumber(basket.collateral),
    deposited: toNumber(basket.deposit),
    realized: toNumber(basket.collateral - basket.deposit),
    openedAt: basket.openedAt * 1000,
    tpPnl: priceOrNull(basket.tpPnl),
    slPnl: priceOrNull(basket.slPnl),
    legs: basket.legs.flatMap((leg) =>
      leg.isOpen
        ? [
            {
              symbol: symbolOf(leg.market),
              entry: toNumber(leg.entryPrice),
              size: toNumber(leg.size),
              marginShare: toNumber(leg.margin),
              tp: priceOrNull(leg.tpPrice),
              sl: priceOrNull(leg.slPrice),
            },
          ]
        : [],
    ),
  };
}

export function useBaskets(): Basket[] {
  const mode = useAccountMode();
  const simulated = useTrade((state) => state.baskets);
  const chain = useChain((state) => state.baskets);
  return useMemo(() => {
    if (mode === "chain") return chain.filter((basket) => basket.status === "open").map(toUiBasket);
    return mode === "demo" ? simulated : [];
  }, [mode, chain, simulated]);
}

export function useBasketsReady() {
  const mode = useAccountMode();
  const hydrated = useTradeHydrated();
  const chainReady = useChain((state) => state.basketsReady);
  return mode === "chain" ? chainReady : mode === "demo" ? hydrated : true;
}

export function useAccountBalance(): number | null {
  const mode = useAccountMode();
  const simulated = useTrade((state) => state.balance);
  const usdc = useChain((state) => state.usdc);
  if (mode === "chain") return usdc == null ? null : toNumber(usdc);
  return mode === "demo" ? simulated : null;
}

export type HistoryItem = Activity & { signature?: string; loading?: boolean };

const reasonKind: Record<CloseReason, Activity["kind"]> = {
  user: "close",
  takeProfit: "tp",
  stopLoss: "sl",
  basketTakeProfit: "tp",
  basketStopLoss: "sl",
  liquidation: "liquidation",
};

function historyItem(basket: ChainBasket, settlement: SettlementState | undefined) {
  const symbols = basket.legs.map((leg) => symbolOf(leg.market));
  const settled = typeof settlement === "object" ? settlement : null;
  const liquidated = basket.status === "liquidated";
  const reason: CloseReason = liquidated ? "liquidation" : (settled?.reason ?? "user");
  const details: Record<CloseReason, string> = {
    user: "Closed basket",
    takeProfit: "Leg take profit, basket settled",
    stopLoss: "Leg stop loss, basket settled",
    basketTakeProfit: "Basket take profit",
    basketStopLoss: "Basket stop loss",
    liquidation: "Liquidated by keeper",
  };
  const payout = settled ? toNumber(settled.payout) : liquidated ? 0 : null;
  const item: HistoryItem = {
    id: basket.address,
    basketId: basket.address,
    kind: reasonKind[reason],
    side: basket.direction,
    symbols,
    detail: details[reason],
    amount: payout ?? 0,
    pnl: payout == null ? null : payout - toNumber(basket.deposit),
    at: settled?.at ?? basket.openedAt * 1000,
    signature: settled?.signature,
    loading: settlement == null || settlement === "loading",
  };
  return item;
}

export function useHistory(): HistoryItem[] {
  const mode = useAccountMode();
  const activity = useTrade((state) => state.activity);
  const baskets = useChain((state) => state.baskets);
  const settlements = useChain((state) => state.settlements);
  return useMemo(() => {
    if (mode === "demo") return activity;
    if (mode !== "chain") return [];
    return baskets
      .filter((basket) => basket.status !== "open")
      .map((basket) => historyItem(basket, settlements[basket.address]))
      .sort((left, right) => right.at - left.at);
  }, [mode, activity, baskets, settlements]);
}

export type TxResult = {
  id?: string;
  signature?: string;
  pnl?: number | null;
  payout?: number | null;
  settled?: boolean;
};

export type TriggerUpdate = {
  tpPnl: number | null;
  slPnl: number | null;
  legs: { symbol: string; tp: number | null; sl: number | null }[];
};

export type TradeActions = {
  mode: AccountMode;
  open: (input: OpenBasketInput) => Promise<TxResult>;
  closeBasket: (basket: Basket) => Promise<TxResult>;
  closeLeg: (basket: Basket, symbol: string, fraction: number) => Promise<TxResult>;
  saveTriggers: (basket: Basket, update: TriggerUpdate) => Promise<TxResult>;
  faucet: (amount: number) => Promise<TxResult>;
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const livePrices = () => priceMap(useMarket.getState().quotes);

function demoActions(mode: AccountMode): TradeActions {
  return {
    mode,
    open: async (input) => {
      await wait(650);
      return { id: useTrade.getState().openBasket(input).id };
    },
    closeBasket: async (basket) => {
      const pnl = useTrade.getState().closeBasket(basket.id, livePrices());
      if (pnl == null) throw new Error("Prices are not available yet.");
      return { pnl, payout: basket.deposited + pnl, settled: true };
    },
    closeLeg: async (basket, symbol, fraction) => {
      const last = basket.legs.length === 1 && fraction >= 0.999;
      const pnl = useTrade.getState().closeLeg(basket.id, symbol, fraction, livePrices());
      if (pnl == null) throw new Error("The price for this leg is not available yet.");
      return { pnl, settled: last, payout: last ? Math.max(0, basket.margin + pnl) : null };
    },
    saveTriggers: async (basket, update) => {
      const trade = useTrade.getState();
      trade.setBasketTriggers(basket.id, update.tpPnl, update.slPnl);
      for (const leg of update.legs) trade.setLegTriggers(basket.id, leg.symbol, leg.tp, leg.sl);
      return {};
    },
    faucet: async () => {
      throw new Error("Connect a wallet to use the devnet faucet.");
    },
  };
}

const units = (value: number | null | undefined) => (value == null || value <= 0 ? 0n : fromNumber(value));
const openSymbols = (basket: ChainBasket) =>
  basket.legs.flatMap((leg) => (leg.isOpen ? [symbolOf(leg.market)] : []));

function chainActions(connection: Connection, owner: PublicKey, wallet: SendTransaction): TradeActions {
  const client = createClient(connection);

  const find = (id: string) => {
    const basket = useChain.getState().baskets.find((item) => item.address === id && item.status === "open");
    if (!basket) throw new ChainError("This basket is no longer open.");
    return basket;
  };

  const refreshUsdc = async () => {
    const info = await connection.getAccountInfo(usdcAccount(owner), "confirmed");
    if (info) useChain.setState({ usdc: decodeTokenAmount(info.data), hasUsdcAccount: true });
  };

  const refresh = async (basket: PublicKey) => {
    const account = await client.account.basket.fetchNullable(basket, "confirmed");
    if (account) upsertBaskets([basketFromChain(basket, account)]);
    await refreshUsdc();
  };

  const track = async <T>(key: string, label: string, run: () => Promise<T>) => {
    setBusy(key, label);
    try {
      return await run();
    } finally {
      setBusy(key, null);
    }
  };

  const send = (symbols: string[], instructions: TransactionInstruction[]) =>
    sendInstructions(connection, owner, instructions, wallet, currentStale(symbols));

  const settle = async (basket: ChainBasket, signature: string) => {
    const activity = await fetchActivity(signature).catch(() => null);
    const settlement = activity ? settlementOf([activity]) : null;
    if (settlement) saveSettlement(basket.address, settlement);
    const closed = activity?.events.find((event) => event.kind === "legClosed");
    return { settlement, realized: closed?.kind === "legClosed" ? toNumber(closed.pnl) : null };
  };

  return {
    mode: "chain",
    open: async (input) => {
      const markets = input.symbols.map((symbol) => MARKET_BY_SYMBOL[symbol]);
      if (markets.length !== 2 || markets.some((market) => !market)) {
        throw new ChainError("Pick two markets that trade on devnet.");
      }
      const plan = planLegs(input.margin, input.weights, input.prices);
      const trigger = (index: number) => ({ tp: units(input.legTp[index]), sl: units(input.legSl[index]) });
      const { address, instructions } = await openBasketInstructions(client, {
        owner,
        id: BigInt(Date.now()),
        direction: input.side,
        markets: [markets[0], markets[1]],
        margins: [fromNumber(plan[0].margin), fromNumber(plan[1].margin)],
        legTriggers: [trigger(0), trigger(1)],
        basketTriggers: { tp: units(input.tpPnl), sl: units(input.slPnl) },
      });
      const key = address.toBase58();
      return track(key, "Opening", async () => {
        const signature = await send(input.symbols, instructions);
        await refresh(address).catch(() => {});
        return { id: key, signature };
      });
    },
    closeBasket: (basket) =>
      track(basket.id, "Closing", async () => {
        const chain = find(basket.id);
        const ref = basketRef(chain);
        const signature = await send(openSymbols(chain), [await closeBasketInstruction(client, owner, ref)]);
        const { settlement } = await settle(chain, signature);
        await refresh(ref.address).catch(() => {});
        return {
          signature,
          settled: true,
          payout: settlement ? toNumber(settlement.payout) : null,
          pnl: settlement ? toNumber(settlement.payout - chain.deposit) : null,
        };
      }),
    closeLeg: (basket, symbol, fraction) =>
      track(basket.id, "Closing", async () => {
        const chain = find(basket.id);
        const index = chain.legs.findIndex((leg) => leg.isOpen && symbolOf(leg.market) === symbol);
        if (index < 0) throw new ChainError("This leg is already closed.");
        const ref = basketRef(chain);
        const bps = clamp(Math.round(fraction * 10_000), 1, 10_000);
        const signature = await send(openSymbols(chain), [
          await partialCloseInstruction(client, owner, ref, index, bps),
        ]);
        const { settlement, realized } = await settle(chain, signature);
        await refresh(ref.address).catch(() => {});
        return {
          signature,
          pnl: realized,
          settled: Boolean(settlement),
          payout: settlement ? toNumber(settlement.payout) : null,
        };
      }),
    saveTriggers: (basket, update) =>
      track(basket.id, "Saving", async () => {
        const chain = find(basket.id);
        const ref = basketRef(chain);
        const instructions: TransactionInstruction[] = [];
        const basketPair = { tp: units(update.tpPnl), sl: units(update.slPnl) };
        if (basketPair.tp !== chain.tpPnl || basketPair.sl !== chain.slPnl) {
          instructions.push(await setTpSlInstruction(client, owner, ref, BASKET_TARGET, basketPair));
        }
        for (const leg of update.legs) {
          const index = chain.legs.findIndex((item) => item.isOpen && symbolOf(item.market) === leg.symbol);
          if (index < 0) continue;
          const pair = { tp: units(leg.tp), sl: units(leg.sl) };
          if (pair.tp !== chain.legs[index].tpPrice || pair.sl !== chain.legs[index].slPrice) {
            instructions.push(await setTpSlInstruction(client, owner, ref, index, pair));
          }
        }
        if (instructions.length === 0) return {};
        const signature = await send([], instructions);
        await refresh(ref.address).catch(() => {});
        return { signature };
      }),
    faucet: (amount) =>
      track("faucet", "Minting", async () => {
        const signature = await send([], [await faucetInstruction(client, owner, fromNumber(amount))]);
        await refreshUsdc().catch(() => {});
        return { signature };
      }),
  };
}

export function useTradeActions(): TradeActions {
  const mode = useAccountMode();
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  return useMemo(
    () =>
      mode === "chain" && publicKey
        ? chainActions(connection, publicKey, sendTransaction)
        : demoActions(mode),
    [mode, connection, publicKey, sendTransaction],
  );
}

export function useBusy(key: string | null | undefined) {
  return useChain((state) => (key ? state.busy[key] : undefined));
}
