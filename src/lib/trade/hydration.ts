"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useTrade } from "./store";
import { useUi } from "./ui-store";

export function useRehydrateStores() {
  useEffect(() => {
    void useUi.persist.rehydrate();
    void useTrade.persist.rehydrate();
  }, []);
}

const subscribe = (callback: () => void) => useTrade.persist.onFinishHydration(callback);

export function useTradeHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => useTrade.persist.hasHydrated(),
    () => false,
  );
}
