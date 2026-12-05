"use client";

import { useEffect } from "react";
import {
  connectCoinbase,
  connectPyth,
  fetchDailyStats,
  type FeedHandle,
  type Tick,
} from "@/lib/market/feeds";
import { useMarket, type QuotePatch } from "@/lib/market/store";
import { FEED_SYMBOLS } from "@/lib/tokens";

const FLUSH_MS = 250;
const STATS_MS = 120_000;

export function MarketFeed({ pyth }: { pyth: boolean }) {
  useEffect(() => {
    const { apply, setSource } = useMarket.getState();
    const pending = new Map<string, QuotePatch>();
    const controller = new AbortController();
    let stopped = false;
    let primary: FeedHandle | null = null;
    let fallback: FeedHandle | null = null;

    const push = ({ symbol, ...patch }: Tick) => {
      pending.set(symbol, { ...pending.get(symbol), ...patch });
    };

    const flush = setInterval(() => {
      if (pending.size === 0) return;
      const batch = Object.fromEntries(pending);
      pending.clear();
      apply(batch);
    }, FLUSH_MS);

    const startFallback = () => {
      if (stopped || fallback) return;
      fallback = connectCoinbase(FEED_SYMBOLS, push, (open) => setSource(open ? "coinbase" : "offline"));
    };

    if (pyth) {
      const feed = connectPyth(FEED_SYMBOLS, push, (open) => setSource(open ? "pyth" : "connecting"));
      primary = feed;
      feed.ready.then((ok) => {
        if (ok) return;
        feed.stop();
        primary = null;
        startFallback();
      });
    } else {
      startFallback();
    }

    const loadStats = () => {
      for (const symbol of FEED_SYMBOLS) {
        fetchDailyStats(symbol, controller.signal)
          .then((tick) => {
            if (!tick || stopped) return;
            const { symbol: key, price, ...stats } = tick;
            const known = useMarket.getState().quotes[key];
            apply({ [key]: known ? stats : { ...stats, price, updatedAt: 0 } });
          })
          .catch(() => {});
      }
    };
    loadStats();
    const statsTimer = setInterval(loadStats, STATS_MS);

    return () => {
      stopped = true;
      controller.abort();
      clearInterval(flush);
      clearInterval(statsTimer);
      primary?.stop();
      fallback?.stop();
    };
  }, [pyth]);

  return null;
}
