"use client";

import { ArrowUpRight, ChevronDown, Droplets, Lock } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { TokenPicker, type PickerItem } from "@/components/rareui/token-picker";
import { toast } from "@/components/rareui/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Hint } from "@/components/ui/hint";
import { Segmented } from "@/components/ui/segmented";
import { PairIcon, TokenIcon } from "@/components/ui/token-icon";
import { LEVERAGE, MMR, priceMove, type Side } from "@/lib/basketMath";
import {
  formatAge,
  formatAmount,
  formatNumber,
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
} from "@/lib/format";
import { FAUCET_AMOUNT, MAX_PRICE_AGE, isDemoMarket } from "@/lib/chain/deployment";
import { STALE_AFTER, oracleAge, staleMarkets, useChain } from "@/lib/chain/store";
import { change24h, priceMap, useMarket, useQuote } from "@/lib/market/store";
import { TOKENS, unitOf } from "@/lib/tokens";
import { useNow } from "@/lib/use-now";
import {
  MAX_SPLIT,
  MIN_MARGIN,
  MIN_SPLIT,
  legPnlAt,
  previewDraft,
  sanitizeDecimal,
  triggerFillNote,
  triggerIssue,
  type DraftPreview,
  type TriggerIssue,
} from "@/lib/trade/preview";
import type { OpenBasketInput } from "@/lib/trade/store";
import { useUi, type Draft } from "@/lib/trade/ui-store";
import { cn } from "@/lib/utils";
import { runWithToast } from "./tx-toast";
import { useAccountBalance, useAccountMode, useTradeActions, type AccountMode } from "./use-account";
import { legColor, legName } from "./use-active";
import { SOL_FAUCET, useFaucet } from "./wallet";

const OPEN_LAMPORTS = 3_000_000;


const tokenItems: PickerItem[] = TOKENS.map((token) => ({
  id: token.symbol,
  name: token.symbol,
  group: token.group,
  description: token.name,
  icon: <TokenIcon symbol={token.symbol} size={18} />,
}));

const sideOptions = [
  { value: "long" as const, label: "Long", tone: "long" as const },
  { value: "short" as const, label: "Short", tone: "short" as const },
];

const marginShortcuts = [
  { label: "10%", share: 0.1 },
  { label: "25%", share: 0.25 },
  { label: "50%", share: 0.5 },
  { label: "Max", share: 1 },
];

function FieldLabel({ children, hint, aside }: { children: ReactNode; hint?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
        {children}
        {hint && <Hint>{hint}</Hint>}
      </span>
      {aside}
    </div>
  );
}

function OracleNote({ symbol, change }: { symbol: string; change: number | null }) {
  const reading = useChain((state) => state.oracles[symbol]);
  const chain = useAccountMode() === "chain";
  const now = useNow();
  const age = now ? oracleAge(reading, now) : null;
  const stale = age != null && age > STALE_AFTER;
  if (isDemoMarket(symbol)) {
    return (
      <p className={cn("font-mono text-[10px]", stale ? "text-warning" : "text-faint")}>
        {age == null ? "demo price" : stale ? `paused ${formatAge(age)}` : `set ${formatAge(age)} ago`}
      </p>
    );
  }
  if (chain && stale && age != null) {
    return <p className="font-mono text-[10px] text-warning">oracle {formatAge(age)} old</p>;
  }
  return (
    <p className={cn("font-mono text-[10px]", change == null ? "text-faint" : change >= 0 ? "text-long" : "text-short")}>
      {formatPct(change)}
    </p>
  );
}

function LegRow({ index, symbol, onPick }: { index: number; symbol: string; onPick: (symbol: string) => void }) {
  const quote = useQuote(symbol);
  const change = change24h(quote);
  return (
    <div className="flex items-center gap-2 rounded-xl bg-surface-2 py-1.5 pl-2.5 pr-3">
      <span className="h-6 w-0.5 shrink-0 rounded-full" style={{ background: legColor(index) }} />
      <TokenPicker
        items={tokenItems}
        value={symbol}
        onChange={onPick}
        label={`${legName(index)} token`}
        triggerClassName="bg-raised shadow-[0_0_0_1px_var(--border)] hover:bg-surface-hover"
      />
      <span className="text-[11px] text-faint">{legName(index)}</span>
      <div className="ml-auto text-right leading-tight">
        {quote ? (
          <p className="font-mono text-[13px] tabular">${formatPrice(quote.price)}</p>
        ) : (
          <span className="skeleton block h-3.5 w-16 rounded" />
        )}
        <OracleNote symbol={symbol} change={change} />
      </div>
    </div>
  );
}

function TriggerInput({
  label,
  prefix,
  value,
  onChange,
  placeholder,
  issue,
  help,
}: {
  label: string;
  prefix?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  issue?: TriggerIssue | null;
  help?: ReactNode;
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <span
        className={cn(
          "flex h-9 items-center gap-1 rounded-lg bg-surface-2 px-2.5 shadow-[inset_0_0_0_1px_var(--border)] focus-within:ring-2 focus-within:ring-ring/40",
          issue?.blocking && "ring-1 ring-short/70",
        )}
      >
        {prefix && <span className="font-mono text-[12px] text-faint">{prefix}</span>}
        <input
          inputMode="decimal"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(sanitizeDecimal(event.target.value))}
          className="w-full min-w-0 bg-transparent font-mono text-[13px] tabular outline-none placeholder:text-faint"
        />
      </span>
      {issue ? (
        <span className={cn("text-[10px] leading-tight", issue.blocking ? "text-short" : "text-warning")}>
          {issue.message}
        </span>
      ) : (
        help && <span className="text-[10px] leading-tight text-faint">{help}</span>
      )}
    </label>
  );
}

export function draftIssues(draft: Draft, preview: DraftPreview) {
  return preview.legs.flatMap((leg) => [
    triggerIssue(draft.side, "tp", leg.tp, { mark: leg.price || null, liquidation: leg.basketLiq }),
    triggerIssue(draft.side, "sl", leg.sl, { mark: leg.price || null, liquidation: leg.basketLiq }),
  ]);
}

function DraftTriggers({ draft, preview }: { draft: Draft; preview: DraftPreview }) {
  const updateDraft = useUi((state) => state.updateDraft);
  const demo = useAccountMode() === "demo";
  const [mode, setMode] = useState<"basket" | "legs">("basket");
  const issues = draftIssues(draft, preview);
  const room = preview.margin - preview.maintenance;
  const slIssue: TriggerIssue | null =
    preview.slPnl != null && preview.margin > 0 && preview.slPnl >= room
      ? { message: "Liquidation would come before this stop.", blocking: false }
      : null;

  const setLeg = (key: "legTp" | "legSl", index: number, value: string) => {
    const next: [string, string] = [...draft[key]];
    next[index] = value;
    updateDraft({ [key]: next });
  };

  return (
    <div className="flex flex-col gap-3 pt-3">
      <Segmented
        label="Trigger type"
        size="sm"
        stretch
        value={mode}
        onChange={setMode}
        options={[
          { value: "basket", label: "Basket PnL" },
          { value: "legs", label: "Per leg price" },
        ]}
      />
      {mode === "basket" ? (
        <div className="grid grid-cols-2 gap-2">
          <TriggerInput
            label="Take profit at"
            prefix="+$"
            value={draft.tpPnl}
            onChange={(value) => updateDraft({ tpPnl: value })}
            placeholder="PnL"
            help={preview.tpPnl && preview.margin ? `${formatPct(preview.tpPnl / preview.margin, 1)} ROE` : "Closes the whole basket"}
          />
          <TriggerInput
            label="Stop loss at"
            prefix="-$"
            value={draft.slPnl}
            onChange={(value) => updateDraft({ slPnl: value })}
            placeholder="Loss"
            issue={slIssue}
            help={preview.slPnl && preview.margin ? `${formatPct(-preview.slPnl / preview.margin, 1)} ROE` : "Closes the whole basket"}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {preview.legs.map((leg, index) => {
            const tpPnl = leg.tp && leg.price ? legPnlAt(draft.side, leg.price, leg.size, leg.tp) : null;
            const slPnl = leg.sl && leg.price ? legPnlAt(draft.side, leg.price, leg.size, leg.sl) : null;
            return (
              <div key={`${leg.symbol}-${index}`} className="flex flex-col gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                  <span className="size-1.5 rounded-full" style={{ background: legColor(index) }} />
                  {leg.symbol}
                  <span className="font-normal text-faint">mark ${formatPrice(leg.price)}</span>
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <TriggerInput
                    label="TP price"
                    prefix="$"
                    value={draft.legTp[index]}
                    onChange={(value) => setLeg("legTp", index, value)}
                    issue={issues[index * 2]}
                    help={tpPnl != null ? `est. ${formatSignedUsd(tpPnl)} on this leg` : undefined}
                  />
                  <TriggerInput
                    label="SL price"
                    prefix="$"
                    value={draft.legSl[index]}
                    onChange={(value) => setLeg("legSl", index, value)}
                    issue={issues[index * 2 + 1]}
                    help={slPnl != null ? `est. ${formatSignedUsd(slPnl)} on this leg` : undefined}
                  />
                </div>
              </div>
            );
          })}
          <p className="text-[11px] leading-snug text-faint">
            A filled leg trigger closes that leg only. Its PnL stays in the basket as margin.
          </p>
        </div>
      )}
      <p className="text-[11px] leading-snug text-faint">{triggerFillNote(!demo)}</p>
    </div>
  );
}

function Row({ label, children, hint }: { label: ReactNode; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[12px]">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        {label}
        {hint && <Hint>{hint}</Hint>}
      </span>
      <span className="font-mono tabular">{children}</span>
    </div>
  );
}

function LiqCell({ price, entry, className }: { price: number | null; entry: number; className?: string }) {
  if (!price) return <span className="text-faint">None</span>;
  return (
    <span className={cn("flex flex-col items-end leading-tight", className)}>
      <span>${formatPrice(price)}</span>
      <span className="text-[10px] opacity-70">{formatPct(priceMove(price, entry), 1)}</span>
    </span>
  );
}

function Summary({ preview }: { preview: DraftPreview }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="overflow-hidden rounded-xl border border-border">
        <table className="w-full text-[12px]">
          <thead>
            <tr className="bg-surface-2 text-[11px] text-muted-foreground">
              <th className="px-3 py-1.5 text-left font-normal">Per leg</th>
              {preview.legs.map((leg, index) => (
                <th key={`${leg.symbol}-${index}`} className="px-3 py-1.5 text-right font-medium text-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full" style={{ background: legColor(index) }} />
                    {leg.symbol}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-mono tabular [&_td]:px-3 [&_td]:py-1.5 [&_tr+tr]:border-t [&_tr+tr]:border-border">
            <tr>
              <td className="font-sans text-muted-foreground">Size</td>
              {preview.legs.map((leg, index) => (
                <td key={index} className="text-right">
                  {formatUsd(leg.notional)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="font-sans text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  Basket liq
                  <Hint>
                    Where this leg is liquidated if the other leg stays where it is now. When the other leg gains, this moves further away.
                  </Hint>
                </span>
              </td>
              {preview.legs.map((leg, index) => (
                <td key={index} className="text-right text-warning">
                  <LiqCell price={leg.basketLiq} entry={leg.price} />
                </td>
              ))}
            </tr>
            <tr>
              <td className="font-sans text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  Isolated liq
                  <Hint>The same leg with only its own share of margin, as on a normal perp exchange.</Hint>
                </span>
              </td>
              {preview.legs.map((leg, index) => (
                <td key={index} className="text-right text-faint">
                  <LiqCell price={leg.isolatedLiq} entry={leg.price} />
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <Row label="Position size">{formatUsd(preview.notional)}</Row>
      <Row label="Maintenance margin" hint={`${MMR * 100}% of the combined position size. The basket is liquidated when equity drops below it.`}>
        {formatUsd(preview.maintenance)}
      </Row>
      <Row label="Fees">None on devnet</Row>
    </div>
  );
}

function ReviewDialog({
  open,
  onClose,
  onConfirm,
  draft,
  preview,
  mode,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  draft: Draft;
  preview: DraftPreview;
  mode: AccountMode;
}) {
  const triggers =
    preview.tpPnl != null || preview.slPnl != null || preview.legs.some((leg) => leg.tp != null || leg.sl != null);
  const long = draft.side === "long";
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Review basket"
      description="Prices can move before the order fills. Liquidation prices update live after opening."
      footer={
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={long ? "long" : "short"} className="flex-[2]" onClick={onConfirm}>
            Open {draft.side} basket
          </Button>
        </div>
      }
    >
      <div className="flex items-center gap-3">
        <PairIcon symbols={draft.symbols} size={30} />
        <div className="leading-tight">
          <p className="text-[15px] font-semibold">
            <span className={long ? "text-long" : "text-short"}>{long ? "Long" : "Short"}</span>{" "}
            {draft.symbols.join(" + ")}
          </p>
          <p className="text-[12px] text-muted-foreground">
            {formatUsd(preview.margin)} margin · {LEVERAGE}x · {formatUsd(preview.notional)} position
          </p>
        </div>
      </div>
      <ul className="mt-4 flex flex-col gap-2">
        {preview.legs.map((leg, index) => (
          <li key={`${leg.symbol}-${index}`} className="rounded-xl bg-surface-2 px-3 py-2.5">
            <div className="flex items-center justify-between text-[13px]">
              <span className="inline-flex items-center gap-2 font-medium">
                <span className="size-1.5 rounded-full" style={{ background: legColor(index) }} />
                {leg.symbol}
                <span className="text-[11px] font-normal text-faint">{formatNumber(leg.weight * 100, 0)}% of margin</span>
              </span>
              <span className="font-mono">{formatUsd(leg.margin)}</span>
            </div>
            <div className="mt-1.5 grid grid-cols-3 gap-2 font-mono text-[11px] text-muted-foreground">
              <span>
                <span className="block font-sans text-[10px] text-faint">Size</span>
                {formatAmount(leg.size)} {unitOf(leg.symbol)}
              </span>
              <span>
                <span className="block font-sans text-[10px] text-faint">Est. entry</span>${formatPrice(leg.price)}
              </span>
              <span className="text-warning">
                <span className="block font-sans text-[10px] text-faint">Basket liq</span>
                {leg.basketLiq ? `$${formatPrice(leg.basketLiq)}` : "None"}
              </span>
            </div>
            {(leg.tp || leg.sl) && (
              <p className="mt-1.5 font-mono text-[11px] text-muted-foreground">
                {leg.tp && <span className="text-long">TP ${formatPrice(leg.tp)}</span>}
                {leg.tp && leg.sl && "  "}
                {leg.sl && <span className="text-short">SL ${formatPrice(leg.sl)}</span>}
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-col gap-1.5">
        <Row label="Maintenance margin">{formatUsd(preview.maintenance)}</Row>
        {preview.tpPnl && <Row label="Basket take profit">{formatSignedUsd(preview.tpPnl)}</Row>}
        {preview.slPnl && <Row label="Basket stop loss">{formatSignedUsd(-preview.slPnl)}</Row>}
      </div>
      <p className="mt-4 rounded-lg border border-dashed border-border-strong px-3 py-2 text-[12px] leading-relaxed text-muted-foreground">
        {mode === "chain"
          ? `Your wallet signs one devnet transaction that opens the basket${triggers ? " and saves its TP/SL" : ""}. The program fills each leg at the on-chain oracle price and takes ${formatUsd(preview.margin)} of test USDC as margin.`
          : "Demo order. The basket opens in this browser at the live price with a simulated USDC balance. Nothing is signed or sent on chain."}
      </p>
    </Dialog>
  );
}

type StaleLeg = { symbol: string; demo: boolean; age: number | null };

const PRICE_LIMIT = MAX_PRICE_AGE % 60 === 0 ? `${MAX_PRICE_AGE / 60} minute` : `${MAX_PRICE_AGE} second`;

const pausedText = (items: StaleLeg[]) => {
  const ages = items.map((item) => (item.age == null ? null : formatAge(item.age)));
  const lead =
    ages[0] != null && ages.every((age) => age === ages[0])
      ? `${items.map((item) => item.symbol).join(" and ")} ${items.length > 1 ? "were" : "was"} last priced ${ages[0]} ago`
      : items
          .map((item, index) => `${item.symbol} ${ages[index] == null ? "has no price yet" : `was last priced ${ages[index]} ago`}`)
          .join(", ");
  return `${lead}. Demo markets only move when the team posts a price with its admin key.`;
};

function Assist({
  mode,
  lowSol,
  needsUsdc,
  stale,
  paused,
}: {
  mode: AccountMode;
  lowSol: boolean;
  needsUsdc: boolean;
  stale: StaleLeg[];
  paused: StaleLeg[];
}) {
  const faucet = useFaucet();
  if (mode !== "chain") {
    if (paused.length === 0) return null;
    return (
      <p className="mb-3 rounded-lg bg-warning/10 px-3 py-2 text-[12px] leading-snug text-warning">
        {pausedText(paused)}{" "}
        {mode === "demo"
          ? `A demo basket on ${paused.length > 1 ? "them" : "it"} stays flat until the next one.`
          : `That is past the program's ${PRICE_LIMIT} limit, so on-chain trades pause until the next one.`}
      </p>
    );
  }
  if (lowSol) {
    return (
      <div className="mb-3 rounded-lg bg-warning/10 px-3 py-2 text-[12px] leading-snug text-warning">
        Your wallet needs a little devnet SOL for network fees.{" "}
        <a href={SOL_FAUCET} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium underline underline-offset-2">
          Get devnet SOL
          <ArrowUpRight className="size-3" />
        </a>
      </div>
    );
  }
  if (needsUsdc) {
    return (
      <div className="mb-3 flex items-center justify-between gap-3 rounded-lg bg-primary/8 px-3 py-2 text-[12px] leading-snug">
        <span className="text-muted-foreground">Margin is paid in devnet test USDC.</span>
        <Button size="sm" variant="secondary" disabled={faucet.busy} onClick={() => void faucet.mint()}>
          <Droplets className="size-3.5" />
          {faucet.busy ? "Minting..." : `Get ${formatNumber(FAUCET_AMOUNT, 0)}`}
        </Button>
      </div>
    );
  }
  const demo = stale.filter((item) => item.demo);
  if (demo.length > 0) {
    return (
      <p className="mb-3 rounded-lg bg-warning/10 px-3 py-2 text-[12px] leading-snug text-warning">
        {pausedText(demo)} That is past the program&apos;s {PRICE_LIMIT} limit, so trading pauses until the next one.
      </p>
    );
  }
  if (stale.length > 0) {
    const names = stale.map((item) => item.symbol).join(" and ");
    const age = stale[0].age;
    return (
      <p className="mb-3 rounded-lg bg-surface-2 px-3 py-2 text-[12px] leading-snug text-muted-foreground">
        {age == null
          ? `Loading the on-chain ${names} price.`
          : `The on-chain ${names} price is ${age < 600 ? `${age}s` : formatAge(age)} old, ${
              age > MAX_PRICE_AGE ? "past" : "too close to"
            } the program's ${PRICE_LIMIT} limit, so this unlocks on the next devnet update.`}
      </p>
    );
  }
  return null;
}

const footnote: Record<AccountMode, string> = {
  chain: "Trades settle on Solana devnet with test USDC.",
  demo: "Demo account: live prices, simulated balance, nothing on chain.",
  none: "Connect a devnet wallet, or try the demo account first.",
};

export function OrderPanel({ className }: { className?: string }) {
  const draft = useUi((state) => state.draft);
  const updateDraft = useUi((state) => state.updateDraft);
  const setLeg = useUi((state) => state.setLeg);
  const setFocus = useUi((state) => state.setFocus);
  const setWalletOpen = useUi((state) => state.setWalletOpen);
  const quotes = useMarket((state) => state.quotes);
  const mode = useAccountMode();
  const balance = useAccountBalance();
  const actions = useTradeActions();
  const lamports = useChain((state) => state.lamports);
  const oracles = useChain((state) => state.oracles);
  const now = useNow();
  const accountReady = mode !== "none";
  const [triggersOpen, setTriggersOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const preview = previewDraft(draft, priceMap(quotes));
  const issues = [
    ...draftIssues(draft, preview),
  ].filter((issue): issue is TriggerIssue => Boolean(issue?.blocking));
  const percent = Math.round(draft.split * 100);
  const fill = ((draft.split - MIN_SPLIT) / (MAX_SPLIT - MIN_SPLIT)) * 100;
  const long = draft.side === "long";
  const triggerCount =
    [draft.tpPnl, draft.slPnl, ...draft.legTp, ...draft.legSl].filter((value) => Number(value) > 0).length;

  const stale =
    mode === "chain" && now
      ? staleMarkets(draft.symbols, oracles, now).map((item) => ({
          ...item,
          age: oracleAge(oracles[item.symbol], now),
        }))
      : [];
  const paused = now
    ? draft.symbols.flatMap((symbol) => {
        const age = oracleAge(oracles[symbol], now);
        return isDemoMarket(symbol) && age != null && age > STALE_AFTER ? [{ symbol, demo: true, age }] : [];
      })
    : [];
  const lowSol = mode === "chain" && lamports != null && lamports < OPEN_LAMPORTS;
  const needsUsdc = mode === "chain" && balance != null && preview.margin > balance;

  const blocker = !accountReady
    ? null
    : !preview.ready
      ? "Waiting for prices"
      : preview.margin <= 0
        ? "Enter margin"
        : preview.margin < MIN_MARGIN
          ? `Minimum margin is ${formatUsd(MIN_MARGIN)}`
          : balance == null
            ? "Loading balance"
            : lowSol
              ? "Needs devnet SOL for fees"
              : preview.margin > balance
                ? mode === "chain"
                  ? "Not enough test USDC"
                  : "Not enough balance"
                : stale.some((item) => item.demo)
                  ? "Demo price paused"
                  : stale.length > 0
                    ? `Waiting for ${stale[0].symbol} oracle`
                    : issues.length > 0
                      ? "Check TP/SL prices"
                      : null;

  const submit = () => {
    const latest = useMarket.getState().quotes;
    const prices = draft.symbols.map((symbol) => latest[symbol]?.price ?? 0);
    setReviewOpen(false);
    if (prices.some((price) => price <= 0)) {
      toast.error("Prices are not available yet");
      return;
    }
    const pair = draft.symbols.join(" + ");
    const input: OpenBasketInput = {
      side: draft.side,
      symbols: [...draft.symbols],
      margin: preview.margin,
      weights: [draft.split, 1 - draft.split],
      prices,
      tpPnl: preview.tpPnl,
      slPnl: preview.slPnl,
      legTp: preview.legs.map((leg) => leg.tp),
      legSl: preview.legs.map((leg) => leg.sl),
    };
    setSubmitting(true);
    void runWithToast(() => actions.open(input), {
      loading: `Opening ${pair} ${draft.side}`,
      pending:
        actions.mode === "chain"
          ? "Approve the transaction in your wallet."
          : `${formatUsd(input.margin)} margin at ${LEVERAGE}x`,
      success: () => ({
        title: `Opened ${pair} ${draft.side} basket`,
        description: `${formatUsd(input.margin)} margin at ${LEVERAGE}x${actions.mode === "chain" ? " on devnet" : ""}.`,
      }),
      error: "Could not open the basket",
    })
      .then((result) => {
        if (!result) return;
        updateDraft({ tpPnl: "", slPnl: "", legTp: ["", ""], legSl: ["", ""] });
        if (result.id) setFocus(result.id);
      })
      .finally(() => setSubmitting(false));
  };

  return (
    <aside className={cn("flex min-h-0 flex-col bg-surface", className)} aria-label="Order">
      <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <Segmented<Side>
          label="Direction"
          stretch
          value={draft.side}
          onChange={(side) => updateDraft({ side, legTp: ["", ""], legSl: ["", ""] })}
          options={sideOptions}
        />

        <div className="flex flex-col gap-2">
          <FieldLabel hint="Both legs share one margin balance. Pick the same token twice and the legs swap.">
            Basket legs
          </FieldLabel>
          {draft.symbols.map((symbol, index) => (
            <LegRow
              key={index}
              index={index}
              symbol={symbol}
              onPick={(next) => setLeg(index === 0 ? 0 : 1, next)}
            />
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <FieldLabel
            aside={
              <span className="font-mono text-[11px] text-muted-foreground">
                {accountReady && balance != null ? `${formatNumber(balance, 2)} ${mode === "chain" ? "test USDC" : "USDC"}` : "-"}
                <span className="ml-1 font-sans text-faint">available</span>
              </span>
            }
          >
            <label htmlFor="order-margin">Margin</label>
          </FieldLabel>
          <div className="flex h-11 items-center gap-2 rounded-xl bg-surface-2 px-3 focus-within:ring-2 focus-within:ring-ring/40">
            <input
              id="order-margin"
              inputMode="decimal"
              autoComplete="off"
              value={draft.margin}
              placeholder="0.00"
              onChange={(event) => updateDraft({ margin: sanitizeDecimal(event.target.value, 2) })}
              className="w-full min-w-0 bg-transparent font-mono text-[16px] tabular outline-none placeholder:text-faint"
            />
            <span className="text-[12px] font-medium text-muted-foreground">USDC</span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {marginShortcuts.map((shortcut) => (
              <button
                key={shortcut.label}
                type="button"
                disabled={!accountReady || balance == null}
                onClick={() =>
                  updateDraft({ margin: (Math.floor((balance ?? 0) * shortcut.share * 100) / 100).toFixed(2) })
                }
                className="press h-7 cursor-pointer rounded-md bg-surface-2 font-mono text-[11px] text-muted-foreground hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
              >
                {shortcut.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <FieldLabel
            hint="How the margin is divided between the legs. Each leg's size is its margin times 3."
            aside={
              <button
                type="button"
                onClick={() => updateDraft({ split: 0.5 })}
                disabled={percent === 50}
                className="cursor-pointer text-[11px] text-primary disabled:cursor-default disabled:text-faint"
              >
                50/50
              </button>
            }
          >
            Margin split
          </FieldLabel>
          <div className="flex items-center justify-between font-mono text-[11px] tabular">
            <span style={{ color: "var(--leg-a)" }}>
              {draft.symbols[0]} {percent}% · {formatUsd(preview.legs[0]?.margin ?? 0)}
            </span>
            <span style={{ color: "var(--leg-b)" }}>
              {formatUsd(preview.legs[1]?.margin ?? 0)} · {100 - percent}% {draft.symbols[1]}
            </span>
          </div>
          <input
            type="range"
            min={MIN_SPLIT * 100}
            max={MAX_SPLIT * 100}
            step={5}
            value={percent}
            onChange={(event) => updateDraft({ split: Number(event.target.value) / 100 })}
            aria-label="Margin split between the two legs"
            aria-valuetext={`${draft.symbols[0]} ${percent}%, ${draft.symbols[1]} ${100 - percent}%`}
            className="range"
            style={{ "--fill": `${fill}%` } as CSSProperties}
          />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-dashed border-border-strong px-3 py-2.5">
          <span className="inline-flex items-center gap-1.5 text-[12px] text-muted-foreground">
            Leverage
            <Hint>Every leg trades at 3x in this version. Adjustable leverage is on the roadmap.</Hint>
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[13px] font-semibold">
            <Lock className="size-3 text-faint" />
            {LEVERAGE}x
          </span>
        </div>

        <div className="rounded-xl bg-surface-2/60 px-3 py-2.5">
          <button
            type="button"
            aria-expanded={triggersOpen}
            onClick={() => setTriggersOpen((value) => !value)}
            className="flex w-full cursor-pointer items-center justify-between text-[12px] font-medium"
          >
            <span className="inline-flex items-center gap-2">
              Take profit / stop loss
              {triggerCount > 0 && (
                <span className="rounded bg-primary/15 px-1.5 font-mono text-[10px] text-primary">{triggerCount}</span>
              )}
            </span>
            <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", triggersOpen && "rotate-180")} />
          </button>
          {triggersOpen && <DraftTriggers draft={draft} preview={preview} />}
        </div>

        {preview.ready ? (
          <Summary preview={preview} />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="skeleton h-28 rounded-xl" />
            <div className="skeleton h-4 rounded" />
            <div className="skeleton h-4 w-2/3 rounded" />
          </div>
        )}
      </div>

      <div className="border-t border-border p-4">
        <Assist mode={mode} lowSol={lowSol} needsUsdc={needsUsdc} stale={stale} paused={paused} />
        {!accountReady ? (
          <Button size="lg" className="w-full" onClick={() => setWalletOpen(true)}>
            Connect wallet
          </Button>
        ) : (
          <Button
            size="lg"
            variant={blocker ? "secondary" : long ? "long" : "short"}
            className="w-full"
            disabled={Boolean(blocker) || submitting}
            onClick={() => setReviewOpen(true)}
          >
            {submitting ? "Opening..." : (blocker ?? `Review ${long ? "long" : "short"} basket`)}
          </Button>
        )}
        <p className="mt-2 text-center text-[11px] text-faint">{footnote[mode]}</p>
      </div>

      <ReviewDialog
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        onConfirm={submit}
        draft={draft}
        preview={preview}
        mode={mode}
      />
    </aside>
  );
}
