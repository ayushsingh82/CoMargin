"use client";

import { useUi } from "@/lib/trade/ui-store";
import { useBaskets } from "./use-account";

export function useFocusedBasket() {
  const focusId = useUi((state) => state.focusId);
  const baskets = useBaskets();
  return focusId ? baskets.find((basket) => basket.id === focusId) : undefined;
}

export const legColor = (index: number) => (index === 0 ? "var(--leg-a)" : "var(--leg-b)");

export const legName = (index: number) => (index === 0 ? "Leg A" : "Leg B");
