"use client";

import { useEffect } from "react";
import { toast } from "@/components/rareui/toast";
import { basketMetrics } from "@/lib/basketMath";
import { formatPrice, formatSignedUsd, formatUsd } from "@/lib/format";
import { priceMap, useMarket } from "@/lib/market/store";
import { snapshotOf, useTrade, type Basket } from "@/lib/trade/store";
import { useAccountMode } from "./use-account";

const pairOf = (basket: Basket) =>
  `${basket.legs.map((leg) => leg.symbol).join(" + ")} ${basket.side}`;

export function Keeper() {
  const mode = useAccountMode();

  useEffect(() => {
    if (mode !== "demo") return;
    const check = () => {
      const prices = priceMap(useMarket.getState().quotes);
      const trade = useTrade.getState();

      for (const basket of trade.baskets) {
        const snapshot = snapshotOf(basket, prices);
        if (!snapshot) continue;
        const metrics = basketMetrics(snapshot);
        const pair = pairOf(basket);

        if (metrics.liquidatable) {
          trade.liquidate(basket.id);
          toast.error("Basket liquidated", {
            description: `${pair}: equity fell below maintenance margin. ${formatUsd(basket.deposited)} of margin was lost.`,
          });
          continue;
        }

        if (basket.tpPnl != null && metrics.pnl >= basket.tpPnl) {
          const pnl = trade.closeBasket(basket.id, prices, "tp");
          toast.success("Basket take profit filled", {
            description: `${pair} closed with ${formatSignedUsd(pnl)} PnL.`,
          });
          continue;
        }

        if (basket.slPnl != null && metrics.pnl <= -basket.slPnl) {
          const pnl = trade.closeBasket(basket.id, prices, "sl");
          toast.warning("Basket stop loss filled", {
            description: `${pair} closed with ${formatSignedUsd(pnl)} PnL.`,
          });
          continue;
        }

        for (const leg of basket.legs) {
          const price = prices[leg.symbol];
          if (price == null) continue;
          const long = basket.side === "long";
          const hitTp = leg.tp != null && (long ? price >= leg.tp : price <= leg.tp);
          const hitSl = leg.sl != null && (long ? price <= leg.sl : price >= leg.sl);
          if (!hitTp && !hitSl) continue;
          const realized = trade.closeLeg(basket.id, leg.symbol, 1, prices, hitTp ? "tp" : "sl");
          const notify = hitTp ? toast.success : toast.warning;
          notify(`${leg.symbol} ${hitTp ? "take profit" : "stop loss"} filled`, {
            description: `Closed at $${formatPrice(price)}. ${formatSignedUsd(realized)} stays in the basket as margin.`,
          });
          break;
        }
      }
    };

    check();
    return useMarket.subscribe((state, previous) => {
      if (state.quotes !== previous.quotes) check();
    });
  }, [mode]);

  return null;
}
