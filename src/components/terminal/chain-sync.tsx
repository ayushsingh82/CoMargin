"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import { useEffect } from "react";
import { toast } from "@/components/rareui/toast";
import { toNumber } from "@/lib/basket/basketMath";
import type { Basket as ChainBasket } from "@/lib/basket/types";
import {
  BASKET_ACCOUNT_SIZE,
  decodeBasket,
  decodeOracle,
  decodeTokenAmount,
  fetchBasketActivity,
  hasLegClose,
  hasSettlement,
  fetchBaskets,
  fetchConfig,
  fetchMarkets,
  readClient,
  readConnection,
  settlementOf,
  usdcAccount,
} from "@/lib/chain/client";
import { MARKETS, MARKET_BY_ADDRESS, PROGRAM_ID, isDemoMarket } from "@/lib/chain/deployment";
import { keepFresh, once } from "@/lib/chain/poll";
import { resetWallet, saveSettlement, sortBaskets, useChain } from "@/lib/chain/store";
import { formatPrice, formatSignedUsd } from "@/lib/format";
import { useMarket } from "@/lib/market/store";
import { TOKEN_MAP } from "@/lib/tokens";
import { viewTx } from "./tx-toast";

const ORACLE_POLL_MS = 15_000;
const BASKET_POLL_MS = 30_000;
const MARKET_POLL_MS = 60_000;

const symbolOf = (market: string) => MARKET_BY_ADDRESS[market]?.symbol ?? market.slice(0, 4);
const pairOf = (basket: ChainBasket) => basket.legs.map((leg) => symbolOf(leg.market)).join(" + ");
const sideOf = (basket: ChainBasket) => (basket.direction === "long" ? "long" : "short");

function hasLiveFeed(symbol: string) {
  const token = TOKEN_MAP[symbol];
  if (!token || isDemoMarket(symbol)) return false;
  return Boolean(token.coinbase || (token.pythId && useMarket.getState().source === "pyth"));
}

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

function reconcile(owner: string, incoming: ChainBasket[], before?: ChainBasket[]) {
  const state = useChain.getState();
  if (state.owner !== owner) return;
  const current = new Map(state.baskets.map((basket) => [basket.address, basket]));
  const untouched = before ? new Set(before) : null;
  const fresh = incoming.filter((basket) => {
    const known = current.get(basket.address);
    return !known || !untouched || untouched.has(known);
  });
  for (const basket of fresh) {
    const known = current.get(basket.address);
    if (known && closedByKeeper(known, basket) && !state.busy[basket.address]) {
      void announce(known, basket);
    }
  }
  const updated = new Set(fresh.map((basket) => basket.address));
  const merged = [...fresh, ...state.baskets.filter((basket) => !updated.has(basket.address))];
  useChain.setState({ baskets: sortBaskets(merged), basketsReady: state.basketsReady || before != null });
}

function applyOracle(index: number, data: Uint8Array | null | undefined) {
  const market = MARKETS[index];
  const reading = data ? decodeOracle(market, data) : null;
  if (!reading) return;
  const previous = useChain.getState().oracles[market.symbol];
  if (previous && previous.publishTime === reading.publishTime && previous.price === reading.price) return;
  useChain.setState((state) => ({ oracles: { ...state.oracles, [market.symbol]: reading } }));
  if (!hasLiveFeed(market.symbol)) {
    useMarket.getState().apply({
      [market.symbol]: { price: reading.price, updatedAt: reading.publishTime * 1000 },
    });
  }
}

const usdcFrom = (data: Uint8Array | null | undefined) => {
  const exists = Boolean(data && data.length >= 72);
  return { usdc: exists && data ? decodeTokenAmount(data) : 0n, hasUsdcAccount: exists };
};

const settling = new Set<string>();

export function ChainSync() {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const owner = publicKey?.toBase58() ?? null;
  const baskets = useChain((state) => state.baskets);

  useEffect(() => {
    const client = readClient();
    return keepFresh("markets", MARKET_POLL_MS, async (alive) => {
      const [config, markets] = await Promise.all([
        once("config", () => fetchConfig(client)),
        once("markets", () => fetchMarkets(client)),
      ]);
      if (alive()) useChain.setState({ config, markets });
    });
  }, []);

  useEffect(
    () =>
      keepFresh("oracles", ORACLE_POLL_MS, async (alive) => {
        const infos = await once("oracles", () =>
          readConnection().getMultipleAccountsInfo(
            MARKETS.map((market) => market.oracle),
            "confirmed",
          ),
        );
        if (alive()) infos.forEach((info, index) => applyOracle(index, info?.data));
      }),
    [],
  );

  useEffect(() => {
    let alive = true;
    const subscriptions = MARKETS.map((market, index) =>
      connection.onAccountChange(
        market.oracle,
        (info) => {
          if (alive) applyOracle(index, info.data);
        },
        "confirmed",
      ),
    );
    return () => {
      alive = false;
      subscriptions.forEach((id) => void connection.removeAccountChangeListener(id).catch(() => {}));
    };
  }, [connection]);

  useEffect(() => {
    resetWallet(owner);
    if (!owner) return;
    const key = new PublicKey(owner);
    const ata = usdcAccount(key);
    const client = readClient();

    const stopBalances = keepFresh("balances", BASKET_POLL_MS, async (alive) => {
      const before = useChain.getState();
      const [wallet, token] = await once(`balances:${owner}`, () =>
        readConnection().getMultipleAccountsInfo([key, ata], "confirmed"),
      );
      const state = useChain.getState();
      if (!alive() || state.owner !== owner) return;
      useChain.setState({
        ...(state.lamports === before.lamports ? { lamports: wallet?.lamports ?? 0 } : {}),
        ...(state.usdc === before.usdc ? usdcFrom(token?.data) : {}),
      });
    });
    const stopBaskets = keepFresh("baskets", BASKET_POLL_MS, async (alive) => {
      const before = useChain.getState().baskets;
      const list = await once(`baskets:${owner}`, () => fetchBaskets(client, key));
      if (alive()) reconcile(owner, list, before);
    });

    return () => {
      stopBalances();
      stopBaskets();
    };
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    let alive = true;
    const key = new PublicKey(owner);
    const mine = () => alive && useChain.getState().owner === owner;
    const usdcSubscription = connection.onAccountChange(
      usdcAccount(key),
      (info) => {
        if (mine()) useChain.setState(usdcFrom(info.data));
      },
      "confirmed",
    );
    const solSubscription = connection.onAccountChange(
      key,
      (info) => {
        if (mine()) useChain.setState({ lamports: info.lamports });
      },
      "confirmed",
    );
    const basketSubscription = connection.onProgramAccountChange(
      PROGRAM_ID,
      ({ accountId, accountInfo }) => {
        if (!alive) return;
        try {
          reconcile(owner, [decodeBasket(accountId, accountInfo.data)]);
        } catch {}
      },
      {
        commitment: "confirmed",
        filters: [{ dataSize: BASKET_ACCOUNT_SIZE }, { memcmp: { offset: 8, bytes: owner } }],
      },
    );

    return () => {
      alive = false;
      void connection.removeAccountChangeListener(usdcSubscription).catch(() => {});
      void connection.removeAccountChangeListener(solSubscription).catch(() => {});
      void connection.removeProgramAccountChangeListener(basketSubscription).catch(() => {});
    };
  }, [connection, owner]);

  useEffect(() => {
    const state = useChain.getState();
    if (!owner || state.owner !== owner || state.baskets !== baskets) return;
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
  }, [baskets, owner]);

  return null;
}
