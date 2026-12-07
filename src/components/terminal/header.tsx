"use client";

import { BookOpen, Settings2 } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { toast } from "@/components/rareui/toast";
import { ThemePicker, ThemeToggle } from "@/components/theme/theme-controls";
import { Popover } from "@/components/ui/popover";
import { DEMO_SYMBOLS } from "@/lib/chain/deployment";
import { useReconnecting } from "@/lib/chain/store";
import { useMarket, type FeedSource } from "@/lib/market/store";
import { site } from "@/lib/site";
import { FEED_SYMBOLS, TOKEN_MAP } from "@/lib/tokens";
import { useTrade } from "@/lib/trade/store";
import { cn } from "@/lib/utils";
import { useAccountMode } from "./use-account";
import { WalletButton } from "./wallet";

const listOf = (symbols: string[]) =>
  symbols.length > 1 ? `${symbols.slice(0, -1).join(", ")} and ${symbols.at(-1)}` : (symbols[0] ?? "");

const pythSymbols = FEED_SYMBOLS.filter((symbol) => TOKEN_MAP[symbol]?.pythId);
const coinbaseSymbols = FEED_SYMBOLS.filter((symbol) => TOKEN_MAP[symbol]?.coinbase);
const coinbaseOnly = FEED_SYMBOLS.filter((symbol) => !TOKEN_MAP[symbol]?.pythId);
const settles = "Trades fill at the on-chain oracle price, shown as On-chain price for each leg.";
const demoNote =
  DEMO_SYMBOLS.length === 0
    ? ""
    : ` ${listOf(DEMO_SYMBOLS)} ${DEMO_SYMBOLS.length > 1 ? "are demo markets" : "is a demo market"} priced on chain by the team.`;

const feedCopy: Record<FeedSource, { label: string; dot: string; detail: string }> = {
  connecting: {
    label: "Connecting",
    dot: "bg-faint",
    detail: "Opening the price stream.",
  },
  pyth: {
    label: "Pyth",
    dot: "bg-long",
    detail: `Live Pyth prices for ${listOf(pythSymbols)}, streamed through this app’s server.${
      coinbaseOnly.length > 0 ? ` ${listOf(coinbaseOnly)} stream from Coinbase.` : ""
    } ${settles}${demoNote}`,
  },
  coinbase: {
    label: "Coinbase",
    dot: "bg-long",
    detail: `Live prices for ${listOf(coinbaseSymbols)} from Coinbase’s public feed. ${settles}${demoNote} Set PYTH_API_KEY on the server to stream Pyth instead.`,
  },
  offline: {
    label: "Reconnecting",
    dot: "bg-short",
    detail: "The price stream dropped. Reconnecting.",
  },
};

function FeedStatus() {
  const source = useMarket((state) => state.source);
  const copy = feedCopy[source];
  return (
    <span className="group/feed relative inline-flex">
      <span
        tabIndex={0}
        className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 font-mono text-[11px] text-muted-foreground outline-none hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span className={cn("size-1.5 rounded-full", copy.dot, source !== "offline" && "animate-live")} />
        <span className="hidden sm:inline">{copy.label}</span>
      </span>
      <span
        role="tooltip"
        className="elevated pointer-events-none absolute right-0 top-[calc(100%+6px)] z-50 w-64 rounded-lg px-3 py-2 text-[12px] leading-[1.45] text-muted-foreground opacity-0 transition-opacity group-focus-within/feed:opacity-100 group-hover/feed:opacity-100"
      >
        <span className="mb-0.5 block font-medium text-foreground">Prices: {copy.label}</span>
        {copy.detail}
      </span>
    </span>
  );
}

function DevnetStatus() {
  const reconnecting = useReconnecting();
  if (!reconnecting) {
    return (
      <span className="hidden rounded-md bg-warning/12 px-2 py-1 font-mono text-[11px] font-medium text-warning sm:inline">
        Devnet
      </span>
    );
  }
  return (
    <span className="group/rpc relative hidden shrink-0 sm:inline-flex">
      <span
        role="status"
        tabIndex={0}
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-warning/12 px-2 py-1 font-mono text-[11px] font-medium text-warning outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      >
        <span className="size-1.5 animate-live rounded-full bg-warning" />
        <span>
          Reconnecting<span className="sr-only lg:not-sr-only"> to devnet</span>
        </span>
      </span>
      <span
        role="tooltip"
        className="elevated pointer-events-none absolute right-0 top-[calc(100%+6px)] z-50 w-64 rounded-lg px-3 py-2 text-[12px] leading-[1.45] text-muted-foreground opacity-0 transition-opacity group-focus-within/rpc:opacity-100 group-hover/rpc:opacity-100"
      >
        <span className="mb-0.5 block font-medium text-foreground">Devnet is not answering</span>
        The public devnet RPC is often rate limited. Balances, baskets and on-chain prices show the last values read and refresh as soon as it answers.
      </span>
    </span>
  );
}

function SettingsMenu() {
  const reset = useTrade((state) => state.reset);
  const demo = useAccountMode() === "demo";
  return (
    <Popover
      className="w-[340px] p-4"
      trigger={({ open, toggle }) => (
        <button
          type="button"
          aria-label="Settings"
          aria-expanded={open}
          onClick={toggle}
          className="press grid size-8 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-surface-hover hover:text-foreground"
        >
          <Settings2 className="size-4" />
        </button>
      )}
    >
      {(close) => (
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-[12px] font-medium">Theme</p>
            <ThemePicker className="mt-2" />
          </div>
          {demo && <div className="h-px bg-border" />}
          {demo && (
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[12px] font-medium">Demo account</p>
                <p className="text-[11px] text-muted-foreground">Clear baskets and restore the balance.</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  reset();
                  close();
                  toast.success("Account reset", { description: "Baskets cleared and balance restored." });
                }}
                className="press h-7 cursor-pointer rounded-md bg-surface-2 px-2.5 text-[12px] hover:bg-surface-hover"
              >
                Reset
              </button>
            </div>
          )}
        </div>
      )}
    </Popover>
  );
}

export function TerminalHeader() {
  return (
    <header className="flex h-[68px] shrink-0 items-center gap-2 bg-surface px-4 pt-1 sm:px-5">
      <Link href="/" aria-label={`${site.name} home`} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
        <Logo size="md" />
      </Link>
      <nav aria-label="Primary" className="ml-3 hidden items-center gap-1 md:flex">
        <span aria-current="page" className="rounded-md bg-surface-2 px-2.5 py-1 text-[13px] font-medium">
          Trade
        </span>
        <Link
          href="/#compare"
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <BookOpen className="size-3.5" />
          Learn
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <FeedStatus />
        <DevnetStatus />
        <SettingsMenu />
        <ThemeToggle />
        <div className="ml-1">
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
