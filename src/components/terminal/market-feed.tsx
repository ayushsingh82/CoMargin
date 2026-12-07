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
import { FEED_SYMBOLS, TOKEN_MAP } from "@/lib/tokens";

const FLUSH_MS = 250;
const STATS_MS = 120_000;

export function MarketFeed({ pyth }: { pyth: boolean }) {
  useEffect(() => {
    const { apply, setSource } = useMarket.getState();
    const pending = new Map<string, QuotePatch>();
    const controller = new AbortController();
    const pythSymbols = new Set(pyth ? FEED_SYMBOLS.filter((symbol) => TOKEN_MAP[symbol]?.pythId) : []);
    let stopped = false;
    let pythPending = pythSymbols.size > 0;
    let pythOpen = false;
    let coinbaseOpen = false;
    let primary: (FeedHandle & { ready: Promise<boolean> }) | null = null;

    const report = () => {
      if (stopped) return;
      setSource(pythOpen ? "pyth" : pythPending ? "connecting" : coinbaseOpen ? "coinbase" : "offline");
    };

    const push = ({ symbol, ...patch }: Tick) => {
      pending.set(symbol, { ...pending.get(symbol), ...patch });
    };

    const pushCoinbase = (tick: Tick) => {
      if (pythOpen && pythSymbols.has(tick.symbol)) return;
      push(tick);
    };

    const flush = setInterval(() => {
      if (pending.size === 0) return;
      const batch = Object.fromEntries(pending);
      pending.clear();
      apply(batch);
    }, FLUSH_MS);

    const fallback = connectCoinbase(FEED_SYMBOLS, pushCoinbase, (open) => {
      coinbaseOpen = open;
      report();
    });

    if (pythSymbols.size > 0) {
      primary = connectPyth([...pythSymbols], push, (open) => {
        pythOpen = open;
        report();
      });
      primary.ready.then((ok) => {
        pythPending = false;
        if (!ok) {
          primary?.stop();
          primary = null;
        }
        report();
      });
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
      fallback.stop();
    };
  }, [pyth]);

  return null;
}
