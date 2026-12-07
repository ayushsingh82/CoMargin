"use client";

import { ArrowUpRight, ChevronRight, CandlestickChart, FlaskConical, Pencil, ShieldCheck, Wallet } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/hint";
import { PairIcon, TokenIcon } from "@/components/ui/token-icon";
import { unitOf } from "@/lib/tokens";
import {
  LEVERAGE,
  basketMetrics,
  isolatedLiquidationPrice,
  legLiquidationPrice,
  legPnl,
  riskTone,
  type BasketMetrics,
  type Side,
} from "@/lib/basketMath";
import { explorerTx } from "@/lib/chain/deployment";
import {
  formatAmount,
  formatNumber,
  formatPct,
  formatPrice,
  formatSignedUsd,
  formatUsd,
} from "@/lib/format";
import { priceMap, useMarket } from "@/lib/market/store";
import { snapshotOf, type Activity, type Basket } from "@/lib/trade/store";
import { useUi } from "@/lib/trade/ui-store";
import { cn, sum } from "@/lib/utils";
import { CloseLegDialog, TriggersDialog } from "./basket-dialogs";
import { runWithToast } from "./tx-toast";
import {
  useAccountMode,
  useBaskets,
  useBasketsReady,
  useBusy,
  useHistory,
  useTradeActions,
  type HistoryItem,
  type TriggerUpdate,
} from "./use-account";
import { legColor } from "./use-active";

const APPROVE = "Approve the transaction in your wallet.";

export function isolatedLiquidated(side: Side, isolated: number | null, mark: number | undefined) {
  if (isolated == null || mark == null) return false;
  return side === "long" ? mark <= isolated : mark >= isolated;
}

const triggerState = (basket: Basket): TriggerUpdate => ({
  tpPnl: basket.tpPnl,
  slPnl: basket.slPnl,
  legs: basket.legs.map((leg) => ({ symbol: leg.symbol, tp: leg.tp, sl: leg.sl })),
});

type Tab = "baskets" | "triggers" | "history";

const toneText = { safe: "text-long", watch: "text-warning", danger: "text-short" } as const;
const toneBar = { safe: "bg-long", watch: "bg-warning", danger: "bg-short" } as const;

const time = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

const pnlClass = (value: number | null | undefined) =>
  value == null || Math.abs(value) < 0.005 ? "text-foreground" : value > 0 ? "text-long" : "text-short";

function ConfirmButton({
  children,
  confirmLabel,
  onConfirm,
  disabled,
}: {
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(timer);
  }, [armed]);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
      className={cn(
        "press h-7 min-w-14 cursor-pointer rounded-md px-2.5 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-50",
        armed ? "bg-short text-short-foreground" : "bg-surface-2 text-foreground hover:bg-surface-hover",
      )}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

function RatioBar({ metrics }: { metrics: BasketMetrics }) {
  const tone = riskTone(metrics.marginRatio);
  const ratio = Number.isFinite(metrics.marginRatio) ? metrics.marginRatio : 1;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
        <div
          className={cn("h-full rounded-full transition-[width,background-color] duration-300", toneBar[tone])}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </div>
      <span className={cn("font-mono", toneText[tone])}>{formatNumber(Math.min(ratio, 9.99) * 100, 1)}%</span>
    </div>
  );
}

function BasketRows({
  basket,
  prices,
  expanded,
  focused,
  onToggle,
  onFocus,
  onTriggers,
  onCloseLeg,
  onClose,
}: {
  basket: Basket;
  prices: Record<string, number>;
  expanded: boolean;
  focused: boolean;
  onToggle: () => void;
  onFocus: () => void;
  onTriggers: () => void;
  onCloseLeg: (symbol: string) => void;
  onClose: () => void;
}) {
  const busy = useBusy(basket.id);
  const snapshot = snapshotOf(basket, prices);
  const metrics = snapshot ? basketMetrics(snapshot) : null;
  const liqs = basket.legs.map((_, index) => (snapshot ? legLiquidationPrice(snapshot, index) : null));
  const isolated = basket.legs.map((leg) => isolatedLiquidationPrice(basket.side, leg, leg.marginShare));
  const protectedLegs = basket.legs.map(
    (leg, index) =>
      Boolean(metrics && !metrics.liquidatable) && isolatedLiquidated(basket.side, isolated[index], prices[leg.symbol]),
  );
  const symbols = basket.symbols;
  const long = basket.side === "long";

  return (
    <tbody className={cn("border-b border-border", focused && "bg-primary/[0.04]")}>
      <tr className="[&>td]:px-3 [&>td]:py-2.5">
        <td>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={expanded ? "Hide legs" : "Show legs"}
              aria-expanded={expanded}
              onClick={onToggle}
              className="press grid size-6 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            >
              <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
            </button>
            <PairIcon symbols={symbols} size={18} />
            <div className="leading-tight">
              <p className="font-medium">{symbols.join(" + ")}</p>
              <p className="text-[10px]">
                <span className={long ? "text-long" : "text-short"}>{long ? "Long" : "Short"}</span>
                <span className="text-faint"> · {LEVERAGE}x</span>
                {busy && <span className="text-primary"> · {busy.toLowerCase()}...</span>}
                {!busy && protectedLegs.some(Boolean) && (
                  <span className="text-long"> · {protectedLegs.filter(Boolean).length === 1 ? "1 leg" : "2 legs"} protected</span>
                )}
              </p>
            </div>
          </div>
        </td>
        <td className="text-right font-mono">{metrics ? formatUsd(metrics.notional) : "-"}</td>
        <td className="text-right font-mono">
          <p>{formatUsd(basket.margin)}</p>
          {Math.abs(basket.realized) > 0.005 && (
            <p className="text-[10px] text-faint">{formatSignedUsd(basket.realized)} realized</p>
          )}
        </td>
        <td className="text-right font-mono">
          <p className={pnlClass(metrics?.pnl)}>{metrics ? formatSignedUsd(metrics.pnl) : "-"}</p>
          <p className="text-[10px] text-faint">{metrics ? formatPct(metrics.roe) : "-"}</p>
        </td>
        <td className="text-right font-mono">{metrics ? formatUsd(metrics.equity) : "-"}</td>
        <td>{metrics ? <RatioBar metrics={metrics} /> : <span className="skeleton block h-3 w-20 rounded" />}</td>
        <td className="text-right font-mono">
          <div className="flex flex-col items-end gap-0.5">
            {basket.legs.map((leg, index) => (
              <span key={leg.symbol} className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full" style={{ background: legColor(index) }} />
                <span className="text-warning">{liqs[index] ? `$${formatPrice(liqs[index])}` : "None"}</span>
              </span>
            ))}
          </div>
        </td>
        <td>
          <button
            type="button"
            onClick={onTriggers}
            className="group/tp inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 font-mono text-[11px] hover:bg-surface-hover"
          >
            {basket.tpPnl == null && basket.slPnl == null ? (
              <span className="text-faint">Add</span>
            ) : (
              <span className="flex flex-col items-start leading-tight">
                <span className="text-long">{basket.tpPnl != null ? formatSignedUsd(basket.tpPnl) : "-"}</span>
                <span className="text-short">{basket.slPnl != null ? formatSignedUsd(-basket.slPnl) : "-"}</span>
              </span>
            )}
            <Pencil className="size-3 text-faint group-hover/tp:text-muted-foreground" />
          </button>
        </td>
        <td>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={onFocus}
              aria-label="Show this basket on the charts"
              aria-pressed={focused}
              className={cn(
                "press grid size-7 cursor-pointer place-items-center rounded-md hover:bg-surface-hover",
                focused ? "bg-primary/12 text-primary" : "text-muted-foreground",
              )}
            >
              <CandlestickChart className="size-3.5" />
            </button>
            <ConfirmButton confirmLabel="Confirm" onConfirm={onClose} disabled={Boolean(busy)}>
              {busy === "Closing" ? "Closing..." : "Close"}
            </ConfirmButton>
          </div>
        </td>
      </tr>
      {expanded &&
        basket.legs.map((leg, index) => {
          const mark = prices[leg.symbol];
          const pnl = mark != null ? legPnl(basket.side, { ...leg, price: mark }) : null;
          const liq = liqs[index];
          const iso = isolated[index];
          const protector = basket.legs.find((other) => other.symbol !== leg.symbol)?.symbol;
          return (
            <tr key={leg.symbol} className="text-[11px] text-muted-foreground [&>td]:px-3 [&>td]:py-1.5">
              <td>
                <div className="flex items-center gap-2 pl-8">
                  <span className="h-4 w-0.5 rounded-full" style={{ background: legColor(index) }} />
                  <TokenIcon symbol={leg.symbol} size={14} />
                  <span className="font-medium text-foreground">{leg.symbol}</span>
                  {protectedLegs[index] && protector && (
                    <span className="inline-flex items-center gap-1 rounded bg-long/12 px-1.5 py-0.5 text-[10px] font-medium text-long">
                      <ShieldCheck className="size-3" />
                      Protected by {protector}
                      <Hint side="top">
                        {`With isolated margin this leg would already be liquidated at $${formatPrice(iso)}. In the basket, ${protector} covers the loss, so it stays open.`}
                      </Hint>
                    </span>
                  )}
                </div>
              </td>
              <td className="text-right font-mono">
                {formatAmount(leg.size)} {unitOf(leg.symbol)}
              </td>
              <td className="text-right font-mono">
                <p>Entry ${formatPrice(leg.entry)}</p>
                <p className="text-foreground">Mark ${formatPrice(mark)}</p>
              </td>
              <td className={cn("text-right font-mono", pnlClass(pnl))}>{formatSignedUsd(pnl)}</td>
              <td />
              <td className="font-mono">
                {liq && mark ? (
                  <span>
                    <span className="text-warning">{formatPct(liq / mark - 1, 1)}</span> to liq
                  </span>
                ) : (
                  "No liq price"
                )}
              </td>
              <td className="text-right font-mono">
                <p className="text-warning">{liq ? `$${formatPrice(liq)}` : "None"}</p>
                <p className={cn("inline-flex items-center gap-1", protectedLegs[index] ? "text-short" : "text-faint")}>
                  iso {iso ? `$${formatPrice(iso)}` : "none"}
                  {protectedLegs[index] && " (passed)"}
                  <Hint side="top">Where this leg would be liquidated with isolated margin and its own share of the basket’s margin.</Hint>
                </p>
              </td>
              <td className="font-mono">
                {leg.tp == null && leg.sl == null ? (
                  <span className="text-faint">-</span>
                ) : (
                  <span className="flex flex-col leading-tight">
                    {leg.tp != null && <span className="text-long">TP ${formatPrice(leg.tp)}</span>}
                    {leg.sl != null && <span className="text-short">SL ${formatPrice(leg.sl)}</span>}
                  </span>
                )}
              </td>
              <td>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => onCloseLeg(leg.symbol)}
                    className="press h-6 cursor-pointer rounded-md px-2 text-[11px] text-muted-foreground hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Partial close
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
    </tbody>
  );
}

function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-3 px-6 py-8 text-center">
      <LogoMark className="size-7 text-faint" />
      <p className="max-w-sm text-[13px] text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

function BasketsTable({ baskets, prices }: { baskets: Basket[]; prices: Record<string, number> }) {
  const focusId = useUi((state) => state.focusId);
  const setFocus = useUi((state) => state.setFocus);
  const actions = useTradeActions();
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [triggersId, setTriggersId] = useState<string | null>(null);
  const [closeTarget, setCloseTarget] = useState<{ id: string; symbol: string } | null>(null);

  const triggersBasket = baskets.find((basket) => basket.id === triggersId) ?? null;
  const closeBasketTarget = closeTarget ? baskets.find((basket) => basket.id === closeTarget.id) : undefined;

  const close = (basket: Basket) => {
    const pair = basket.symbols.join(" + ");
    const chain = actions.mode === "chain";
    void runWithToast(() => actions.closeBasket(basket), {
      loading: `Closing ${pair}`,
      pending: chain ? APPROVE : undefined,
      success: (result) => ({
        title: "Basket closed",
        description:
          result.pnl != null
            ? `${pair} closed with ${formatSignedUsd(result.pnl)} PnL${
                result.payout != null ? `. ${formatUsd(result.payout)} returned to your ${chain ? "wallet" : "balance"}` : ""
              }.`
            : `${pair} closed and the margin was returned.`,
      }),
      error: "Could not close the basket",
    }).then((result) => {
      if (result && useUi.getState().focusId === basket.id) setFocus(null);
    });
  };

  return (
    <>
      <table className="w-full min-w-[980px] text-[12px]">
        <thead className="sticky top-0 z-10 bg-surface text-[11px] text-faint shadow-[inset_0_-1px_0_var(--border)]">
          <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:font-normal">
            <th className="text-left">Basket</th>
            <th className="text-right">Size</th>
            <th className="text-right">Margin</th>
            <th className="text-right">
              {actions.mode === "chain" ? (
                <span className="inline-flex items-center gap-1">
                  PnL
                  <Hint side="bottom">
                    Unrealized, at the live market price. A close fills at the on-chain oracle price, so the realized amount can differ a little.
                  </Hint>
                </span>
              ) : (
                "PnL"
              )}
            </th>
            <th className="text-right">Equity</th>
            <th className="text-left">
              <span className="inline-flex items-center gap-1">
                Margin ratio
                <Hint side="bottom">Maintenance margin divided by equity. The basket is liquidated at 100%.</Hint>
              </span>
            </th>
            <th className="text-right">Liq. prices</th>
            <th className="text-left">Basket TP/SL</th>
            <th className="text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        {baskets.map((basket) => (
          <BasketRows
            key={basket.id}
            basket={basket}
            prices={prices}
            expanded={!collapsed.includes(basket.id)}
            focused={focusId === basket.id}
            onToggle={() =>
              setCollapsed((current) =>
                current.includes(basket.id) ? current.filter((id) => id !== basket.id) : [...current, basket.id],
              )
            }
            onFocus={() => setFocus(focusId === basket.id ? null : basket.id)}
            onTriggers={() => setTriggersId(basket.id)}
            onCloseLeg={(symbol) => setCloseTarget({ id: basket.id, symbol })}
            onClose={() => close(basket)}
          />
        ))}
      </table>
      <TriggersDialog basket={triggersBasket} onClose={() => setTriggersId(null)} />
      <CloseLegDialog
        target={closeBasketTarget && closeTarget ? { basket: closeBasketTarget, symbol: closeTarget.symbol } : null}
        onClose={() => setCloseTarget(null)}
      />
    </>
  );
}

type TriggerRow = {
  key: string;
  basket: Basket;
  label: string;
  condition: string;
  current: string;
  cancel: () => void;
};

function TriggersTable({ baskets, prices }: { baskets: Basket[]; prices: Record<string, number> }) {
  const actions = useTradeActions();
  const save = (basket: Basket, update: TriggerUpdate, label: string) =>
    void runWithToast(() => actions.saveTriggers(basket, update), {
      loading: `Cancelling ${label.toLowerCase()}`,
      pending: actions.mode === "chain" ? APPROVE : undefined,
      success: () => ({ title: `${label} cancelled` }),
      error: "Could not cancel the trigger",
    });
  const withLeg = (basket: Basket, symbol: string, patch: { tp?: null; sl?: null }) => {
    const current = triggerState(basket);
    return { ...current, legs: current.legs.map((leg) => (leg.symbol === symbol ? { ...leg, ...patch } : leg)) };
  };

  const rows: TriggerRow[] = baskets.flatMap((basket) => {
    const snapshot = snapshotOf(basket, prices);
    const pnl = snapshot ? basketMetrics(snapshot).pnl : null;
    const long = basket.side === "long";
    const list: TriggerRow[] = [];
    if (basket.tpPnl != null)
      list.push({
        key: `${basket.id}-tp`,
        basket,
        label: "Basket take profit",
        condition: `PnL ≥ ${formatSignedUsd(basket.tpPnl)}`,
        current: formatSignedUsd(pnl),
        cancel: () => save(basket, { ...triggerState(basket), tpPnl: null }, "Basket take profit"),
      });
    if (basket.slPnl != null)
      list.push({
        key: `${basket.id}-sl`,
        basket,
        label: "Basket stop loss",
        condition: `PnL ≤ ${formatSignedUsd(-basket.slPnl)}`,
        current: formatSignedUsd(pnl),
        cancel: () => save(basket, { ...triggerState(basket), slPnl: null }, "Basket stop loss"),
      });
    for (const leg of basket.legs) {
      const mark = prices[leg.symbol];
      if (leg.tp != null)
        list.push({
          key: `${basket.id}-${leg.symbol}-tp`,
          basket,
          label: `${leg.symbol} take profit`,
          condition: `Price ${long ? "≥" : "≤"} $${formatPrice(leg.tp)}`,
          current: `$${formatPrice(mark)}`,
          cancel: () => save(basket, withLeg(basket, leg.symbol, { tp: null }), `${leg.symbol} take profit`),
        });
      if (leg.sl != null)
        list.push({
          key: `${basket.id}-${leg.symbol}-sl`,
          basket,
          label: `${leg.symbol} stop loss`,
          condition: `Price ${long ? "≤" : "≥"} $${formatPrice(leg.sl)}`,
          current: `$${formatPrice(mark)}`,
          cancel: () => save(basket, withLeg(basket, leg.symbol, { sl: null }), `${leg.symbol} stop loss`),
        });
    }
    return list;
  });

  if (rows.length === 0) {
    return <EmptyState>No active triggers. Add take profit or stop loss from a basket row or when you open an order.</EmptyState>;
  }

  return (
    <table className="w-full min-w-[640px] text-[12px]">
      <thead className="sticky top-0 z-10 bg-surface text-[11px] text-faint shadow-[inset_0_-1px_0_var(--border)]">
        <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-left [&>th]:font-normal">
          <th>Basket</th>
          <th>Trigger</th>
          <th>Condition</th>
          <th>Now</th>
          <th>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-b border-border [&>td]:px-3 [&>td]:py-2">
            <td>
              <span className="inline-flex items-center gap-2">
                <PairIcon symbols={row.basket.symbols} size={14} />
                {row.basket.symbols.join(" + ")}{" "}
                <span className={row.basket.side === "long" ? "text-long" : "text-short"}>{row.basket.side}</span>
              </span>
            </td>
            <td>{row.label}</td>
            <td className="font-mono">{row.condition}</td>
            <td className="font-mono text-muted-foreground">{row.current}</td>
            <td className="text-right">
              <button
                type="button"
                onClick={row.cancel}
                className="press h-6 cursor-pointer rounded-md px-2 text-[11px] text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              >
                Cancel
              </button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const activityTone: Record<Activity["kind"], string> = {
  open: "bg-primary/12 text-primary",
  close: "bg-surface-2 text-foreground",
  partial: "bg-surface-2 text-foreground",
  tp: "bg-long/12 text-long",
  sl: "bg-short/12 text-short",
  liquidation: "bg-short/12 text-short",
};

const activityLabel: Record<Activity["kind"], string> = {
  open: "Open",
  close: "Close",
  partial: "Partial",
  tp: "Take profit",
  sl: "Stop loss",
  liquidation: "Liquidation",
};

function HistoryTable({ activity, chain }: { activity: HistoryItem[]; chain: boolean }) {
  if (activity.length === 0) {
    return (
      <EmptyState>
        {chain
          ? "Closed and liquidated baskets from this wallet show up here with their final PnL."
          : "Opens, closes, triggers and liquidations will show up here."}
      </EmptyState>
    );
  }
  return (
    <table className="w-full min-w-[640px] text-[12px]">
      <thead className="sticky top-0 z-10 bg-surface text-[11px] text-faint shadow-[inset_0_-1px_0_var(--border)]">
        <tr className="[&>th]:px-3 [&>th]:py-2 [&>th]:text-left [&>th]:font-normal">
          <th>Time</th>
          <th>Basket</th>
          <th>Event</th>
          <th className="text-right!">{chain ? "Returned" : "Amount"}</th>
          <th className="text-right!">PnL</th>
          {chain && (
            <th>
              <span className="sr-only">Transaction</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {activity.map((item) => (
          <tr key={item.id} className="border-b border-border [&>td]:px-3 [&>td]:py-2">
            <td className="font-mono text-muted-foreground">{time.format(item.at)}</td>
            <td>
              <span className="inline-flex items-center gap-2">
                <PairIcon symbols={item.symbols} size={14} />
                {item.symbols.join(" + ")}{" "}
                <span className={item.side === "long" ? "text-long" : "text-short"}>{item.side}</span>
              </span>
            </td>
            <td>
              <span className="inline-flex items-center gap-2">
                <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-medium", activityTone[item.kind])}>
                  {activityLabel[item.kind]}
                </span>
                <span className="text-muted-foreground">{item.detail}</span>
              </span>
            </td>
            <td className="text-right font-mono">
              {item.loading && item.pnl == null ? <span className="skeleton ml-auto block h-3 w-14 rounded" /> : item.pnl == null ? "-" : formatUsd(item.amount)}
            </td>
            <td className={cn("text-right font-mono", pnlClass(item.pnl))}>
              {item.loading && item.pnl == null ? <span className="skeleton ml-auto block h-3 w-12 rounded" /> : item.pnl == null ? "-" : formatSignedUsd(item.pnl)}
            </td>
            {chain && (
              <td className="text-right">
                {item.signature && (
                  <a
                    href={explorerTx(item.signature)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="View the settlement transaction"
                    className="inline-grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-surface-hover hover:text-foreground"
                  >
                    <ArrowUpRight className="size-3.5" />
                  </a>
                )}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Positions({ className }: { className?: string }) {
  const [tab, setTab] = useState<Tab>("baskets");
  const mode = useAccountMode();
  const baskets = useBaskets();
  const activity = useHistory();
  const quotes = useMarket((state) => state.quotes);
  const setWalletOpen = useUi((state) => state.setWalletOpen);
  const setDemo = useUi((state) => state.setDemo);
  const hydrated = useBasketsReady();
  const accountReady = mode !== "none";
  const prices = priceMap(quotes);

  const metrics = baskets
    .map((basket) => snapshotOf(basket, prices))
    .filter((snapshot) => snapshot != null)
    .map((snapshot) => basketMetrics(snapshot));
  const equity = sum(metrics.map((item) => item.equity));
  const pnl = sum(metrics.map((item) => item.pnl));
  const triggerCount = sum(
    baskets.map(
      (basket) =>
        Number(basket.tpPnl != null) +
        Number(basket.slPnl != null) +
        sum(basket.legs.map((leg) => Number(leg.tp != null) + Number(leg.sl != null))),
    ),
  );

  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "baskets", label: "Baskets", count: baskets.length },
    { value: "triggers", label: "Triggers", count: triggerCount },
    { value: "history", label: "History" },
  ];

  let body: ReactNode;
  if (!hydrated) {
    body = (
      <div className="flex flex-col gap-2 p-3">
        <div className="skeleton h-10 rounded-lg" />
        <div className="skeleton h-10 rounded-lg" />
      </div>
    );
  } else if (!accountReady && baskets.length === 0) {
    body = (
      <EmptyState
        action={
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setWalletOpen(true)}>
              <Wallet className="size-3.5" />
              Connect wallet
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setDemo(true)}>
              <FlaskConical className="size-3.5" />
              Use demo account
            </Button>
          </div>
        }
      >
        Connect a wallet or start a demo account to open baskets.
      </EmptyState>
    );
  } else if (tab === "baskets") {
    body =
      baskets.length === 0 ? (
        <EmptyState>No open baskets yet. Pick two tokens in the order panel and open one.</EmptyState>
      ) : (
        <BasketsTable baskets={baskets} prices={prices} />
      );
  } else if (tab === "triggers") {
    body = <TriggersTable baskets={baskets} prices={prices} />;
  } else {
    body = <HistoryTable activity={activity} chain={mode === "chain"} />;
  }

  return (
    <section className={cn("flex min-h-0 flex-col bg-surface", className)} aria-label="Positions">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-2">
        <div role="tablist" aria-label="Account" className="flex items-center gap-1">
          {tabs.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={cn(
                "press inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium",
                tab === item.value ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
              {item.count != null && item.count > 0 && (
                <span className="rounded bg-primary/15 px-1 font-mono text-[10px] text-primary">{item.count}</span>
              )}
            </button>
          ))}
        </div>
        {hydrated && baskets.length > 0 && (
          <div className="ml-auto hidden items-center gap-4 pr-2 font-mono text-[11px] sm:flex">
            <span className="text-faint">
              Equity <span className="text-foreground">{formatUsd(equity)}</span>
            </span>
            <span className="text-faint">
              Unrealized <span className={pnlClass(pnl)}>{formatSignedUsd(pnl)}</span>
            </span>
          </div>
        )}
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-auto">{body}</div>
    </section>
  );
}
