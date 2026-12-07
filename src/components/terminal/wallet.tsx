"use client";

import { WalletReadyState } from "@solana/wallet-adapter-base";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  ArrowUpRight,
  ChevronDown,
  Copy,
  Droplets,
  FlaskConical,
  LogOut,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { toast } from "@/components/rareui/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Popover } from "@/components/ui/popover";
import { toNumber } from "@/lib/basket/basketMath";
import { FAUCET_AMOUNT, explorerAddress } from "@/lib/chain/deployment";
import { useChain } from "@/lib/chain/store";
import { formatNumber, formatUsd, shortAddress } from "@/lib/format";
import { STARTING_BALANCE, useTrade } from "@/lib/trade/store";
import { useUi } from "@/lib/trade/ui-store";
import { cn } from "@/lib/utils";
import { runWithToast } from "./tx-toast";
import { useAccountMode, useBusy, useTradeActions } from "./use-account";

export const SOL_FAUCET = "https://faucet.solana.com";
export const LOW_SOL_LAMPORTS = 10_000_000;

const RECOMMENDED = [
  { name: "Phantom", url: "https://phantom.com/download" },
  { name: "Solflare", url: "https://solflare.com/download" },
];

function WalletGlyph({ icon, className }: { icon?: string; className?: string }) {
  if (!icon) {
    return (
      <span className={cn("grid size-7 place-items-center rounded-lg bg-surface-2 text-muted-foreground", className)}>
        <Wallet className="size-3.5" />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn("size-7 shrink-0 rounded-lg bg-contain bg-center bg-no-repeat", className)}
      style={{ backgroundImage: `url("${icon}")` }}
    />
  );
}

export function WalletModal() {
  const open = useUi((state) => state.walletOpen);
  const setOpen = useUi((state) => state.setWalletOpen);
  const setDemo = useUi((state) => state.setDemo);
  const { wallets, select } = useWallet();

  const detected = wallets.filter(
    (wallet) =>
      wallet.readyState === WalletReadyState.Installed ||
      wallet.readyState === WalletReadyState.Loadable,
  );
  const missing = RECOMMENDED.filter(
    (item) => !detected.some((wallet) => wallet.adapter.name === item.name),
  );

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Connect a wallet"
      description="CoMargin runs on Solana devnet. Phantom and Solflare are supported."
    >
      <ul className="flex flex-col gap-1.5">
        {detected.map((wallet) => (
          <li key={wallet.adapter.name}>
            <button
              type="button"
              onClick={() => {
                select(wallet.adapter.name);
                setOpen(false);
              }}
              className="press flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-left hover:border-border-strong hover:bg-surface-hover"
            >
              <WalletGlyph icon={wallet.adapter.icon} />
              <span className="flex-1 text-[14px] font-medium">{wallet.adapter.name}</span>
              <span className="rounded-md bg-long/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-long">
                Detected
              </span>
            </button>
          </li>
        ))}
        {missing.map((item) => (
          <li key={item.name}>
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="press flex w-full items-center gap-3 rounded-xl border border-dashed border-border-strong px-3 py-2.5 hover:bg-surface-hover"
            >
              <WalletGlyph />
              <span className="flex-1 text-[14px] font-medium">Get {item.name}</span>
              <ArrowUpRight className="size-4 text-muted-foreground" />
            </a>
          </li>
        ))}
      </ul>

      <div className="my-4 flex items-center gap-3 text-[11px] text-faint">
        <span className="h-px flex-1 bg-border" />
        or try it without a wallet
        <span className="h-px flex-1 bg-border" />
      </div>

      <button
        type="button"
        onClick={() => {
          setDemo(true);
          setOpen(false);
          toast.info("Demo account ready", {
            description: `${formatUsd(STARTING_BALANCE)} of simulated USDC. Nothing touches the chain.`,
          });
        }}
        className="press flex w-full cursor-pointer items-center gap-3 rounded-xl bg-primary/10 px-3 py-2.5 text-left text-primary hover:bg-primary/15"
      >
        <span className="grid size-7 place-items-center rounded-lg bg-primary/15">
          <FlaskConical className="size-3.5" />
        </span>
        <span className="flex-1">
          <span className="block text-[14px] font-medium">Use a demo account</span>
          <span className="block text-[12px] opacity-80">Simulated balance, same terminal</span>
        </span>
      </button>
    </Dialog>
  );
}

export function useFaucet() {
  const actions = useTradeActions();
  const busy = Boolean(useBusy("faucet"));
  const mint = (amount = FAUCET_AMOUNT) =>
    runWithToast(() => actions.faucet(amount), {
      loading: `Minting ${formatNumber(amount, 0)} test USDC`,
      pending: "Approve the transaction in your wallet.",
      success: () => ({
        title: `${formatNumber(amount, 0)} test USDC added`,
        description: "Devnet USDC for trying baskets. It has no real value.",
      }),
      error: "Faucet failed",
    });
  return { mint, busy };
}

function Balance({ value, decimals }: { value: number | null; decimals: number }) {
  if (value == null) return <span className="skeleton inline-block h-3 w-16 rounded" />;
  return <span>{formatNumber(value, decimals)}</span>;
}

function MenuRow({
  icon: Icon,
  label,
  onClick,
  href,
  tone,
}: {
  icon: typeof Copy;
  label: string;
  onClick?: () => void;
  href?: string;
  tone?: "danger";
}) {
  const className = cn(
    "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-surface-hover",
    tone === "danger" ? "text-short" : "text-foreground",
  );
  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={className}>
        <Icon className="size-3.5 text-muted-foreground" />
        {label}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      <Icon className={cn("size-3.5", tone === "danger" ? "text-short" : "text-muted-foreground")} />
      {label}
    </button>
  );
}

export function WalletButton() {
  const { publicKey, connected, connecting, disconnect, wallet } = useWallet();
  const demo = useUi((state) => state.demo);
  const setDemo = useUi((state) => state.setDemo);
  const setOpen = useUi((state) => state.setWalletOpen);
  const balance = useTrade((state) => state.balance);
  const reset = useTrade((state) => state.reset);
  const usdc = useChain((state) => state.usdc);
  const lamports = useChain((state) => state.lamports);
  const faucet = useFaucet();
  const lowSol = lamports != null && lamports < LOW_SOL_LAMPORTS;

  if (connected && publicKey) {
    const address = publicKey.toBase58();
    return (
      <Popover
        className="w-64 p-1.5"
        trigger={({ toggle, open }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="press flex h-8 cursor-pointer items-center gap-2 rounded-lg bg-surface-2 pl-1.5 pr-2 text-[13px] font-medium hover:bg-surface-hover"
          >
            <WalletGlyph icon={wallet?.adapter.icon} className="size-5 rounded-md" />
            <span className="font-mono text-[12px]">{shortAddress(address)}</span>
            <ChevronDown className={cn("size-3.5 text-muted-foreground transition-transform", open && "rotate-180")} />
          </button>
        )}
      >
        {(close) => (
          <div>
            <div className="px-2.5 pb-2 pt-1.5">
              <p className="text-[11px] text-muted-foreground">{wallet?.adapter.name} on devnet</p>
              <p className="mt-0.5 font-mono text-[12px]">{shortAddress(address, 6)}</p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-[11px]">
                <div className={cn("rounded-lg bg-surface-2 px-2 py-1.5", lowSol && "ring-1 ring-warning/60")}>
                  <p className="text-faint">Devnet SOL</p>
                  <p className="font-mono text-foreground">
                    <Balance value={lamports == null ? null : lamports / 1e9} decimals={4} />
                  </p>
                </div>
                <div className="rounded-lg bg-surface-2 px-2 py-1.5">
                  <p className="text-faint">Test USDC</p>
                  <p className="font-mono text-foreground">
                    <Balance value={usdc == null ? null : toNumber(usdc)} decimals={2} />
                  </p>
                </div>
              </div>
              {lowSol && (
                <p className="mt-2 text-[11px] leading-snug text-warning">
                  Low on devnet SOL. Every transaction needs a little for fees.
                </p>
              )}
              <Button
                size="sm"
                className="mt-2.5 w-full"
                disabled={faucet.busy}
                onClick={() => {
                  close();
                  void faucet.mint();
                }}
              >
                <Droplets className="size-3.5" />
                {faucet.busy ? "Minting..." : `Get ${formatNumber(FAUCET_AMOUNT, 0)} test USDC`}
              </Button>
            </div>
            <div className="h-px bg-border" />
            <div className="pt-1">
              <MenuRow
                icon={Copy}
                label="Copy address"
                onClick={() => {
                  navigator.clipboard
                    .writeText(address)
                    .then(() => toast.success("Address copied"))
                    .catch(() => toast.error("Could not copy the address"));
                  close();
                }}
              />
              <MenuRow icon={Droplets} label="Get devnet SOL" href={SOL_FAUCET} />
              <MenuRow icon={ArrowUpRight} label="View on explorer" href={explorerAddress(address)} />
              <MenuRow
                icon={LogOut}
                label="Disconnect"
                tone="danger"
                onClick={() => {
                  close();
                  disconnect().catch(() => {});
                }}
              />
            </div>
          </div>
        )}
      </Popover>
    );
  }

  if (connecting) {
    return (
      <Button size="sm" variant="secondary" disabled>
        Connecting...
      </Button>
    );
  }

  if (demo) {
    return (
      <Popover
        className="w-60 p-1.5"
        trigger={({ toggle, open }) => (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            className="press flex h-8 cursor-pointer items-center gap-2 rounded-lg bg-primary/12 px-2.5 text-[13px] font-medium text-primary hover:bg-primary/18"
          >
            <FlaskConical className="size-3.5" />
            Demo
            <ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />
          </button>
        )}
      >
        {(close) => (
          <div>
            <div className="px-2.5 pb-2 pt-1.5">
              <p className="text-[11px] text-muted-foreground">Demo account</p>
              <p className="mt-0.5 font-mono text-[13px]">{formatUsd(balance)} USDC</p>
            </div>
            <div className="h-px bg-border" />
            <div className="pt-1">
              <MenuRow
                icon={Wallet}
                label="Connect a real wallet"
                onClick={() => {
                  close();
                  setOpen(true);
                }}
              />
              <MenuRow
                icon={RotateCcw}
                label="Reset demo balance"
                onClick={() => {
                  reset();
                  close();
                  toast.success("Demo reset", { description: "Balance and baskets cleared." });
                }}
              />
              <MenuRow
                icon={LogOut}
                label="Exit demo"
                tone="danger"
                onClick={() => {
                  setDemo(false);
                  close();
                }}
              />
            </div>
          </div>
        )}
      </Popover>
    );
  }

  return (
    <Button size="sm" variant="dashed" onClick={() => setOpen(true)} className="font-mono text-[12px]">
      <Wallet className="size-3.5" />
      Connect
    </Button>
  );
}

export function useAccountReady() {
  return useAccountMode() !== "none";
}
