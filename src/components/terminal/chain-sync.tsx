"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { useEffect } from "react";
import { toast } from "@/components/rareui/toast";
import { toNumber } from "@/lib/basket/basketMath";
import type { Basket as ChainBasket } from "@/lib/basket/types";
import {
  BASKET_ACCOUNT_SIZE,
  createClient,
  decodeBasket,
  decodeOracle,
  decodeTokenAmount,
  fetchBasketActivity,
  hasLegClose,
  hasSettlement,
  fetchBaskets,
  fetchConfig,
  fetchMarkets,
  settlementOf,
  usdcAccount,
} from "@/lib/chain/client";
import { MARKETS, MARKET_BY_ADDRESS, PROGRAM_ID } from "@/lib/chain/deployment";
import { resetWallet, saveSettlement, sortBaskets, useChain } from "@/lib/chain/store";
import { formatPrice, formatSignedUsd } from "@/lib/format";
import { useMarket } from "@/lib/market/store";
import { viewTx } from "./tx-toast";

const ORACLE_POLL_MS = 15_000;
const BASKET_POLL_MS = 30_000;
const MARKET_POLL_MS = 60_000;

const symbolOf = (market: string) => MARKET_BY_ADDRESS[market]?.symbol ?? "?";
const pairOf = (basket: ChainBasket) => basket.legs.map((leg) => symbolOf(leg.market)).join(" + ");
const sideOf = (basket: ChainBasket) => (basket.direction === "long" ? "long" : "short");

function closedByKeeper(before: ChainBasket, after: ChainBasket) {
  if (before.status !== "open") return false;
  if (after.status !== "open") return true;
  return before.legs.some(
    (leg, index) => leg.isOpen && (!after.legs[index].isOpen || after.legs[index].size < leg.size),
  );
}

async function announce(before: ChainBasket, after: ChainBasket) {
  const activity = await fetchBasketActivity(new PublicKey(after.address), hasLegClose, 3).catch(() => []);
  const latest = activity.find((entry) => entry.events.some((event) => event.kind === "legClosed"));
  const closes = latest?.events.flatMap((event) => (event.kind === "legClosed" ? [event] : [])) ?? [];
  const settlement = settlementOf(activity);
  if (settlement) saveSettlement(after.address, settlement);
  const reason = closes[0]?.reason ?? (after.status === "liquidated" ? "liquidation" : null);
  if (!reason || reason === "user") return;
  const action = latest ? viewTx(latest.signature) : undefined;
  const pair = pairOf(before);
  const pnl = settlement ? toNumber(settlement.payout - before.deposit) : null;

  if (reason === "liquidation") {
    toast.error("Basket liquidated", {
      description: `${pair} ${sideOf(before)} fell below maintenance margin, so the keeper closed both legs.`,
      action,
    });
    return;
  }
  if (reason === "basketTakeProfit" || reason === "basketStopLoss") {
    const show = reason === "basketTakeProfit" ? toast.success : toast.warning;
    show(reason === "basketTakeProfit" ? "Basket take profit hit" : "Basket stop loss hit", {
      description: `The keeper closed ${pair}${pnl == null ? "" : ` for ${formatSignedUsd(pnl)}`}.`,
      action,
    });
    return;
  }
  const leg = closes[0];
  const symbol = symbolOf(before.legs[leg.leg]?.market ?? "");
  const show = reason === "takeProfit" ? toast.success : toast.warning;
  show(`${symbol} ${reason === "takeProfit" ? "take profit" : "stop loss"} hit`, {
    description: `The keeper closed the ${symbol} leg at $${formatPrice(toNumber(leg.price))}${
      settlement ? ", which settled the basket" : ""
    }.`,
    action,
  });
}

function reconcile(owner: string, incoming: ChainBasket[], full: boolean) {
  const state = useChain.getState();
  if (state.owner !== owner) return;
  const previous = new Map(state.baskets.map((basket) => [basket.address, basket]));
  for (const basket of incoming) {
    const before = previous.get(basket.address);
    if (before && closedByKeeper(before, basket) && !state.busy[basket.address]) {
      void announce(before, basket);
    }
  }
  const merged = full
    ? incoming
    : [
        ...incoming,
        ...state.baskets.filter((basket) => !incoming.some((item) => item.address === basket.address)),
      ];
  useChain.setState({ baskets: sortBaskets(merged), basketsReady: full || state.basketsReady });
}

const settling = new Set<string>();

export function ChainSync() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const owner = publicKey?.toBase58() ?? null;
  const baskets = useChain((state) => state.baskets);

  useEffect(() => {
    let alive = true;
    const client = createClient(connection);
    const load = () =>
      Promise.all([fetchConfig(client), fetchMarkets(client)])
        .then(([config, markets]) => {
          if (alive) useChain.setState({ config, markets });
        })
        .catch(() => {});
    void load();
    const timer = setInterval(load, MARKET_POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [connection]);

  useEffect(() => {
    let alive = true;
    const apply = (index: number, data: Uint8Array | null | undefined) => {
      const market = MARKETS[index];
      const reading = data ? decodeOracle(market, data) : null;
      if (!alive || !reading) return;
      const previous = useChain.getState().oracles[market.symbol];
      if (previous && previous.publishTime === reading.publishTime && previous.price === reading.price) return;
      useChain.setState((state) => ({ oracles: { ...state.oracles, [market.symbol]: reading } }));
      if (market.oracleKind === "mock") {
        useMarket.getState().apply({
          [market.symbol]: { price: reading.price, updatedAt: reading.publishTime * 1000 },
        });
      }
    };
    const load = () =>
      connection
        .getMultipleAccountsInfo(
          MARKETS.map((market) => market.oracle),
          "confirmed",
        )
        .then((infos) => infos.forEach((info, index) => apply(index, info?.data)))
        .catch(() => {});
    void load();
    const timer = setInterval(load, ORACLE_POLL_MS);
    const subscriptions = MARKETS.map((market, index) =>
      connection.onAccountChange(market.oracle, (info) => apply(index, info.data), "confirmed"),
    );
    return () => {
      alive = false;
      clearInterval(timer);
      subscriptions.forEach((id) => void connection.removeAccountChangeListener(id).catch(() => {}));
    };
  }, [connection]);

  useEffect(() => {
    resetWallet(owner);
    if (!owner) return;
    let alive = true;
    const key = new PublicKey(owner);
    const client = createClient(connection);
    const ata = usdcAccount(key);

    const applyUsdc = (data: Uint8Array | null | undefined) => {
      if (!alive) return;
      const exists = Boolean(data && data.length >= 72);
      useChain.setState({ usdc: exists && data ? decodeTokenAmount(data) : 0n, hasUsdcAccount: exists });
    };
    const loadBalances = () => {
      connection
        .getAccountInfo(ata, "confirmed")
        .then((info) => applyUsdc(info?.data ?? null))
        .catch(() => {});
      connection
        .getBalance(key, "confirmed")
        .then((lamports) => {
          if (alive) useChain.setState({ lamports });
        })
        .catch(() => {});
    };
    const loadBaskets = () =>
      fetchBaskets(client, key)
        .then((list) => {
          if (alive) reconcile(owner, list, true);
        })
        .catch(() => {});

    loadBalances();
    void loadBaskets();
    const usdcSubscription = connection.onAccountChange(ata, (info) => applyUsdc(info.data), "confirmed");
    const solSubscription = connection.onAccountChange(
      key,
      (info) => {
        if (alive) useChain.setState({ lamports: info.lamports });
      },
      "confirmed",
    );
    const basketSubscription = connection.onProgramAccountChange(
      PROGRAM_ID,
      ({ accountId, accountInfo }) => {
        if (!alive) return;
        try {
          reconcile(owner, [decodeBasket(accountId, accountInfo.data)], false);
        } catch {}
      },
      {
        commitment: "confirmed",
        filters: [{ dataSize: BASKET_ACCOUNT_SIZE }, { memcmp: { offset: 8, bytes: owner } }],
      },
    );
    const timer = setInterval(() => {
      loadBalances();
      void loadBaskets();
    }, BASKET_POLL_MS);

    return () => {
      alive = false;
      clearInterval(timer);
      void connection.removeAccountChangeListener(usdcSubscription).catch(() => {});
      void connection.removeAccountChangeListener(solSubscription).catch(() => {});
      void connection.removeProgramAccountChangeListener(basketSubscription).catch(() => {});
    };
  }, [connection, owner]);

  useEffect(() => {
    const missing = baskets.filter(
      (basket) =>
        basket.status !== "open" && !useChain.getState().settlements[basket.address] && !settling.has(basket.address),
    );
    if (missing.length === 0) return;
    let alive = true;
    void (async () => {
      for (const basket of missing) {
        if (!alive) return;
        settling.add(basket.address);
        try {
          const activity = await fetchBasketActivity(new PublicKey(basket.address), hasSettlement);
          saveSettlement(basket.address, settlementOf(activity) ?? "missing");
        } catch {
          saveSettlement(basket.address, "missing");
        } finally {
          settling.delete(basket.address);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [baskets]);

  return null;
}
