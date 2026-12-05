"use client";

import { useTrade } from "@/lib/trade/store";
import { useUi } from "@/lib/trade/ui-store";

export function useFocusedBasket() {
  const focusId = useUi((state) => state.focusId);
  return useTrade((state) =>
    focusId ? state.baskets.find((basket) => basket.id === focusId) : undefined,
  );
}

export const legColor = (index: number) => (index === 0 ? "var(--leg-a)" : "var(--leg-b)");

export const legName = (index: number) => (index === 0 ? "Leg A" : "Leg B");
