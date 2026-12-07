"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { PairIcon } from "@/components/ui/token-icon";
import {
  basketMetrics,
  legLiquidationPrice,
  type BasketSnapshot,
} from "@/lib/basketMath";
import { staleMarkets, useChain } from "@/lib/chain/store";
import { formatAmount, formatPct, formatPrice, formatSignedUsd, formatUsd } from "@/lib/format";
import { unitOf } from "@/lib/tokens";
import { priceMap, useMarket } from "@/lib/market/store";
import {
  legPnlAt,
  parseOptional,
  sanitizeDecimal,
  triggerFillNote,
  triggerIssue,
  type TriggerIssue,
} from "@/lib/trade/preview";
import { snapshotOf, type Basket } from "@/lib/trade/store";
import { useUi } from "@/lib/trade/ui-store";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/utils";
import { runWithToast } from "./tx-toast";
import { useBusy, useTradeActions } from "./use-account";
import { legColor } from "./use-active";

const APPROVE = "Approve the transaction in your wallet.";

function Field({
  label,
  prefix,
  value,
  onChange,
  issue,
  help,
}: {
  label: string;
  prefix: string;
  value: string;
  onChange: (value: string) => void;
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
        <span className="font-mono text-[12px] text-faint">{prefix}</span>
        <input
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(sanitizeDecimal(event.target.value))}
          placeholder="None"
          className="w-full min-w-0 bg-transparent font-mono text-[13px] tabular outline-none placeholder:text-faint"
        />
      </span>
      {issue ? (
        <span className={cn("text-[10px] leading-tight", issue.blocking ? "text-short" : "text-warning")}>{issue.message}</span>
      ) : (
        help && <span className="text-[10px] leading-tight text-faint">{help}</span>
      )}
    </label>
  );
}

const asText = (value: number | null) => (value == null ? "" : String(value));

function TriggersForm({ basket, onDone }: { basket: Basket; onDone: () => void }) {
  const quotes = useMarket((state) => state.quotes);
  const actions = useTradeActions();
  const busy = useBusy(basket.id);
  const [tp, setTp] = useState(asText(basket.tpPnl));
  const [sl, setSl] = useState(asText(basket.slPnl));
  const [legTp, setLegTp] = useState(basket.legs.map((leg) => asText(leg.tp)));
  const [legSl, setLegSl] = useState(basket.legs.map((leg) => asText(leg.sl)));

  const prices = priceMap(quotes);
  const snapshot = snapshotOf(basket, prices);
  const metrics = snapshot ? basketMetrics(snapshot) : null;
  const tpValue = parseOptional(tp);
  const slValue = parseOptional(sl);

  const basketTpIssue: TriggerIssue | null =
    tpValue != null && metrics && tpValue <= metrics.pnl
      ? { message: "Already above this PnL, so it would fill right away.", blocking: true }
      : null;
  const basketSlIssue: TriggerIssue | null =
    slValue != null && metrics && -slValue >= metrics.pnl
      ? { message: "PnL is already below this loss, so it would fill right away.", blocking: true }
      : slValue != null && metrics && slValue >= basket.margin - metrics.maintenance
        ? { message: "Liquidation would likely come before this stop.", blocking: false }
        : null;

  const legRows = basket.legs.map((leg, index) => {
    const mark = prices[leg.symbol] ?? null;
    const liq = snapshot ? legLiquidationPrice(snapshot, index) : null;
    const tpPrice = parseOptional(legTp[index] ?? "");
    const slPrice = parseOptional(legSl[index] ?? "");
    return {
      leg,
      index,
      mark,
      tpPrice,
      slPrice,
      tpIssue: tpPrice === leg.tp ? null : triggerIssue(basket.side, "tp", tpPrice, { entry: leg.entry, mark, liquidation: liq }),
      slIssue: slPrice === leg.sl ? null : triggerIssue(basket.side, "sl", slPrice, { entry: leg.entry, mark, liquidation: liq }),
    };
  });

  const changed =
    tpValue !== basket.tpPnl ||
    slValue !== basket.slPnl ||
    legRows.some((row) => row.tpPrice !== row.leg.tp || row.slPrice !== row.leg.sl);
  const blocked =
    Boolean(basketTpIssue?.blocking || basketSlIssue?.blocking) ||
    legRows.some((row) => row.tpIssue?.blocking || row.slIssue?.blocking);

  const save = () => {
    const chain = actions.mode === "chain";
    onDone();
    void runWithToast(
      () =>
        actions.saveTriggers(basket, {
          tpPnl: tpValue,
          slPnl: slValue,
          legs: legRows.map((row) => ({ symbol: row.leg.symbol, tp: row.tpPrice, sl: row.slPrice })),
        }),
      {
        loading: "Saving triggers",
        pending: chain ? APPROVE : undefined,
        success: () => ({
          title: "Triggers saved",
          description: chain
            ? "Stored on the basket account. The keeper bot checks them every few seconds."
            : "The demo keeper checks them on every price update.",
        }),
        error: "Could not save the triggers",
      },
    );
  };

  const update = (setter: (value: string[]) => void, current: string[], index: number, value: string) => {
    const next = [...current];
    next[index] = value;
    setter(next);
  };

  return (
    <div className="flex flex-col gap-5">
      <section>
        <p className="text-[12px] font-medium">Basket PnL</p>
        <p className="text-[11px] text-muted-foreground">
          Closes every leg when the combined PnL reaches a level. Now {formatSignedUsd(metrics?.pnl)}.
        </p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Field label="Take profit at" prefix="+$" value={tp} onChange={setTp} issue={basketTpIssue} />
          <Field label="Stop loss at" prefix="-$" value={sl} onChange={setSl} issue={basketSlIssue} />
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <div>
          <p className="text-[12px] font-medium">Per leg price</p>
          <p className="text-[11px] text-muted-foreground">Closes one leg. Its PnL stays in the basket as margin.</p>
        </div>
        {legRows.map((row) => {
          const tpPnl = row.tpPrice ? legPnlAt(basket.side, row.leg.entry, row.leg.size, row.tpPrice) : null;
          const slPnl = row.slPrice ? legPnlAt(basket.side, row.leg.entry, row.leg.size, row.slPrice) : null;
          return (
            <div key={row.leg.symbol} className="flex flex-col gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                <span className="size-1.5 rounded-full" style={{ background: legColor(row.index) }} />
                {row.leg.symbol}
                <span className="font-normal text-faint">
                  entry ${formatPrice(row.leg.entry)} · mark ${formatPrice(row.mark)}
                </span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <Field
                  label="TP price"
                  prefix="$"
                  value={legTp[row.index] ?? ""}
                  onChange={(value) => update(setLegTp, legTp, row.index, value)}
                  issue={row.tpIssue}
                  help={tpPnl != null ? `est. ${formatSignedUsd(tpPnl)} total on this leg` : undefined}
                />
                <Field
                  label="SL price"
                  prefix="$"
                  value={legSl[row.index] ?? ""}
                  onChange={(value) => update(setLegSl, legSl, row.index, value)}
                  issue={row.slIssue}
                  help={slPnl != null ? `est. ${formatSignedUsd(slPnl)} total on this leg` : undefined}
                />
              </div>
            </div>
          );
        })}
      </section>
      <p className="text-[11px] leading-snug text-faint">{triggerFillNote(actions.mode === "chain")}</p>
      <div className="flex gap-2 border-t border-border pt-4">
        <Button variant="outline" className="flex-1" onClick={onDone}>
          Cancel
        </Button>
        <Button className="flex-[2]" disabled={blocked || !changed || Boolean(busy)} onClick={save}>
          {busy ? "Waiting for the last transaction..." : changed ? "Save triggers" : "No changes"}
        </Button>
      </div>
    </div>
  );
}

export function TriggersDialog({ basket, onClose }: { basket: Basket | null; onClose: () => void }) {
  return (
    <Dialog
      open={Boolean(basket)}
      onClose={onClose}
      title="Take profit / stop loss"
      description={basket ? `${basket.symbols.join(" + ")} ${basket.side} basket` : undefined}
    >
      {basket && <TriggersForm basket={basket} onDone={onClose} />}
    </Dialog>
  );
}

const shares = [0.25, 0.5, 0.75, 1];

function CloseForm({ basket, initialSymbol, onDone }: { basket: Basket; initialSymbol: string; onDone: () => void }) {
  const quotes = useMarket((state) => state.quotes);
  const actions = useTradeActions();
  const busy = useBusy(basket.id);
  const oracles = useChain((state) => state.oracles);
  const now = useNow();
  const setFocus = useUi((state) => state.setFocus);
  const [symbol, setSymbol] = useState(
    basket.legs.some((leg) => leg.symbol === initialSymbol) ? initialSymbol : basket.legs[0].symbol,
  );
  const [percent, setPercent] = useState(50);

  const prices = priceMap(quotes);
  const chain = actions.mode === "chain";
  const leg = basket.legs.find((item) => item.symbol === symbol);
  if (!leg) {
    return <p className="text-[13px] text-muted-foreground">This leg is already closed.</p>;
  }
  const onChain = chain ? oracles[symbol]?.price : undefined;
  const mark = onChain ?? prices[symbol];
  const fraction = percent / 100;
  const realized = mark ? fraction * legPnlAt(basket.side, leg.entry, leg.size, mark) : 0;
  const lastLeg = basket.legs.length === 1 && percent === 100;

  const remaining = basket.legs
    .map((item) => ({
      symbol: item.symbol,
      entry: item.entry,
      size: item.symbol === symbol ? item.size * (1 - fraction) : item.size,
      price: prices[item.symbol] ?? item.entry,
    }))
    .filter((item) => item.size > 1e-12);
  const after: BasketSnapshot = {
    side: basket.side,
    margin: basket.margin + realized,
    legs: remaining.map(({ entry, size, price }) => ({ entry, size, price })),
  };
  const before = snapshotOf(basket, prices);
  const liqBefore = Object.fromEntries(
    basket.legs.map((item, position) => [item.symbol, before ? legLiquidationPrice(before, position) : null]),
  );
  const liquidatable = before ? basketMetrics(before).liquidatable : false;
  const stale = chain && now ? staleMarkets(basket.legs.map((item) => item.symbol), oracles, now) : [];
  const blocker = busy
    ? "Waiting for the last transaction"
    : !mark
      ? "Waiting for price"
      : liquidatable
        ? "Below maintenance margin"
        : stale.length > 0
          ? `Waiting for ${stale[0].symbol} oracle`
          : null;

  const confirm = () => {
    const title = percent === 100 ? `Closed the ${symbol} leg` : `Closed ${percent}% of ${symbol}`;
    onDone();
    void runWithToast(() => actions.closeLeg(basket, symbol, fraction), {
      loading: lastLeg ? "Closing basket" : `Closing ${percent}% of ${symbol}`,
      pending: chain ? APPROVE : undefined,
      success: (result) =>
        result.settled
          ? {
              title: "Basket closed",
              description:
                result.payout != null
                  ? `${formatUsd(result.payout)} returned to your ${chain ? "wallet" : "balance"}.`
                  : "The remaining margin was returned.",
            }
          : {
              title,
              description: `${result.pnl != null ? formatSignedUsd(result.pnl) : "PnL"} realized and kept in the basket as margin.`,
            },
      error: "Could not close the leg",
    }).then((result) => {
      if (result?.settled) setFocus(null);
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {basket.legs.length > 1 && (
        <Segmented
          label="Leg to close"
          stretch
          value={symbol}
          onChange={setSymbol}
          options={basket.legs.map((item) => ({ value: item.symbol, label: item.symbol }))}
        />
      )}
      <div>
        <div className="flex items-baseline justify-between">
          <span className="text-[12px] text-muted-foreground">Amount</span>
          <span className="font-mono text-[18px] font-semibold tabular">{percent}%</span>
        </div>
        <input
          type="range"
          min={1}
          max={100}
          value={percent}
          onChange={(event) => setPercent(Number(event.target.value))}
          aria-label={`Share of ${symbol} to close`}
          className="range mt-2"
          style={{ "--fill": `${percent}%`, "--track-a": "var(--primary)", "--track-b": "var(--surface-hover)" } as CSSProperties}
        />
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {shares.map((share) => (
            <button
              key={share}
              type="button"
              onClick={() => setPercent(share * 100)}
              className={cn(
                "press h-7 cursor-pointer rounded-md font-mono text-[11px] hover:bg-surface-hover",
                percent === share * 100 ? "bg-primary/15 text-primary" : "bg-surface-2 text-muted-foreground",
              )}
            >
              {share * 100}%
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5 rounded-xl bg-surface-2 p-3 text-[12px]">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Closing</span>
          <span className="font-mono">
            {formatAmount(leg.size * fraction)} {unitOf(symbol)} at ${formatPrice(mark)}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Est. realized PnL</span>
          <span className={cn("font-mono", realized >= 0 ? "text-long" : "text-short")}>{formatSignedUsd(realized)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Est. basket margin after</span>
          <span className="font-mono">{formatUsd(after.margin)}</span>
        </div>
        <p className="mt-1 text-[11px] leading-snug text-faint">
          {!chain
            ? "Estimated at the live price. The demo fills at the price when you confirm."
            : onChain != null
              ? "Estimated at the on-chain oracle price the program fills at. It can move before the transaction lands."
              : "Estimated at the market price until the on-chain price loads. The program fills at the on-chain oracle price."}
        </p>
      </div>
      {liquidatable && (
        <p className="rounded-lg bg-short/10 px-3 py-2 text-[12px] leading-snug text-short">
          Equity is below maintenance margin, so the program only allows liquidation now. You can still close the whole basket.
        </p>
      )}
      {lastLeg ? (
        <p className="text-[12px] text-muted-foreground">
          This is the last leg, so the basket closes and an estimated {formatUsd(Math.max(0, after.margin))} returns to your{" "}
          {chain ? "wallet" : "balance"}.
        </p>
      ) : (
        <div className="flex flex-col gap-1.5">
          <p className="text-[12px] text-muted-foreground">Liquidation prices after this close</p>
          {remaining.map((item, position) => {
            const next = legLiquidationPrice(after, position);
            const previous = liqBefore[item.symbol];
            return (
              <div key={item.symbol} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[12px]">
                <span className="font-medium">{item.symbol}</span>
                <span className="font-mono text-muted-foreground">
                  {previous ? `$${formatPrice(previous)}` : "None"}
                  <span className="mx-1.5 text-faint">to</span>
                  <span className="text-warning">{next ? `$${formatPrice(next)}` : "None"}</span>
                  {next && item.price ? (
                    <span className="ml-1.5 text-faint">({formatPct(next / item.price - 1, 1)})</span>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex gap-2 border-t border-border pt-4">
        <Button variant="outline" className="flex-1" onClick={onDone}>
          Cancel
        </Button>
        <Button variant="inverted" className="flex-[2]" disabled={Boolean(blocker)} onClick={confirm}>
          {blocker ?? (lastLeg ? "Close basket" : `Close ${percent}% of ${symbol}`)}
        </Button>
      </div>
    </div>
  );
}

export function CloseLegDialog({
  target,
  onClose,
}: {
  target: { basket: Basket; symbol: string } | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={Boolean(target)}
      onClose={onClose}
      title="Partial close"
      description={
        target ? (
          <span className="inline-flex items-center gap-2">
            <PairIcon symbols={target.basket.symbols} size={14} />
            {target.basket.symbols.join(" + ")} {target.basket.side}
          </span>
        ) : undefined
      }
    >
      {target && <CloseForm basket={target.basket} initialSymbol={target.symbol} onDone={onClose} />}
    </Dialog>
  );
}
