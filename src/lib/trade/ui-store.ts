import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Side } from "@/lib/basketMath";
import { DEFAULT_PAIR, TOKEN_MAP, appSymbol } from "@/lib/tokens";

export type Draft = {
  side: Side;
  symbols: [string, string];
  margin: string;
  split: number;
  tpPnl: string;
  slPnl: string;
  legTp: [string, string];
  legSl: [string, string];
};

export type MainView = "charts" | "compare";

type UiState = {
  draft: Draft;
  view: MainView;
  focusId: string | null;
  timeframe: number;
  demo: boolean;
  walletOpen: boolean;
  fitLines: boolean;
  updateDraft: (patch: Partial<Draft>) => void;
  setLeg: (index: 0 | 1, symbol: string) => void;
  setView: (view: MainView) => void;
  setFocus: (id: string | null) => void;
  setTimeframe: (seconds: number) => void;
  setDemo: (demo: boolean) => void;
  setWalletOpen: (open: boolean) => void;
  setFitLines: (fitLines: boolean) => void;
};

export const initialDraft: Draft = {
  side: "long",
  symbols: DEFAULT_PAIR,
  margin: "100",
  split: 0.5,
  tpPnl: "",
  slPnl: "",
  legTp: ["", ""],
  legSl: ["", ""],
};

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      draft: initialDraft,
      view: "charts",
      focusId: null,
      timeframe: 900,
      demo: false,
      walletOpen: false,
      fitLines: true,
      updateDraft: (patch) =>
        set((state) => ({ draft: { ...state.draft, ...patch }, focusId: null })),
      setLeg: (index, symbol) =>
        set((state) => {
          const symbols: [string, string] = [...state.draft.symbols];
          const other = index === 0 ? 1 : 0;
          if (symbols[other] === symbol) symbols[other] = symbols[index];
          symbols[index] = symbol;
          return {
            draft: { ...state.draft, symbols, legTp: ["", ""], legSl: ["", ""] },
            focusId: null,
          };
        }),
      setView: (view) => set({ view }),
      setFocus: (focusId) => set({ focusId }),
      setTimeframe: (timeframe) => set({ timeframe }),
      setDemo: (demo) => set({ demo }),
      setWalletOpen: (walletOpen) => set({ walletOpen }),
      setFitLines: (fitLines) => set({ fitLines }),
    }),
    {
      name: "basket-ui-v1",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({
        timeframe: state.timeframe,
        demo: state.demo,
        view: state.view,
        fitLines: state.fitLines,
        draft: { ...state.draft, tpPnl: "", slPnl: "", legTp: ["", ""], legSl: ["", ""] },
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<UiState>;
        const symbols = saved.draft?.symbols?.map(appSymbol) as [string, string] | undefined;
        const valid =
          Array.isArray(symbols) &&
          symbols.length === 2 &&
          symbols[0] !== symbols[1] &&
          symbols.every((symbol) => symbol in TOKEN_MAP);
        return {
          ...current,
          ...saved,
          draft: { ...current.draft, ...saved.draft, symbols: valid ? symbols : DEFAULT_PAIR },
        };
      },
    },
  ),
);
