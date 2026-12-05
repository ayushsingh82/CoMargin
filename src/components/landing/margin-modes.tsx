import type { ReactNode } from "react";
import { TokenIcon } from "@/components/ui/token-icon";
import { cn } from "@/lib/utils";
import { Section } from "./section";

function Chip({ symbol, dim }: { symbol: string; dim?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border border-border bg-raised px-2 py-1 text-[11px] font-medium",
        dim && "opacity-45",
      )}
    >
      <TokenIcon symbol={symbol} size={14} />
      {symbol}
    </span>
  );
}

function Pool({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg px-3 py-2 text-center font-mono text-[11px]", className)}>{children}</div>
  );
}

function Wire() {
  return <span aria-hidden className="mx-auto block h-4 w-px bg-border-strong" />;
}

function IsolatedDiagram() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {[
        ["AVAX", "$50"],
        ["LINK", "$50"],
      ].map(([symbol, margin]) => (
        <div key={symbol} className="flex flex-col items-center rounded-xl border border-dashed border-border-strong p-3">
          <Chip symbol={symbol} />
          <Wire />
          <Pool className="w-full bg-surface-2 text-muted-foreground">{margin}</Pool>
        </div>
      ))}
    </div>
  );
}

function CrossDiagram() {
  return (
    <div className="flex flex-col items-center rounded-xl border border-dashed border-short/40 p-3">
      <div className="flex flex-wrap justify-center gap-1.5">
        <Chip symbol="AVAX" />
        <Chip symbol="LINK" />
        <Chip symbol="BTC" />
        <Chip symbol="WIF" />
      </div>
      <Wire />
      <Pool className="w-full bg-short/10 text-short">Whole account</Pool>
    </div>
  );
}

function BasketDiagram() {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-3">
      <div className="flex flex-col items-center rounded-xl border border-primary/50 bg-primary/5 p-3">
        <div className="flex gap-1.5">
          <Chip symbol="AVAX" />
          <Chip symbol="LINK" />
        </div>
        <Wire />
        <Pool className="w-full bg-primary/12 text-primary">$100 shared</Pool>
      </div>
      <div className="flex flex-col items-center justify-end rounded-xl border border-dashed border-border-strong p-3">
        <Chip symbol="BTC" dim />
        <Wire />
        <Pool className="bg-surface-2 text-faint">Safe</Pool>
      </div>
    </div>
  );
}

const modes = [
  {
    name: "Isolated",
    verdict: "Safe, but stubborn",
    body: "Each position stands alone. A winner can’t help a loser, so one bad leg gets liquidated even when the trade as a whole is fine.",
    diagram: <IsolatedDiagram />,
    tone: "text-muted-foreground",
  },
  {
    name: "Cross",
    verdict: "Flexible, but all or nothing",
    body: "Every position shares the whole account. Winners support losers, but one bad trade can drain everything you hold.",
    diagram: <CrossDiagram />,
    tone: "text-short",
  },
  {
    name: "Basket",
    verdict: "The middle path",
    body: "You choose which positions back each other. They share margin with each other and nothing else, so the rest of your account is untouched.",
    diagram: <BasketDiagram />,
    tone: "text-primary",
    featured: true,
  },
];

export function MarginModes() {
  return (
    <Section
      id="modes"
      eyebrow="The problem"
      title="Traders get two margin modes. Both have a flaw."
      lede="Isolated margin protects your account but lets a good trade die one leg at a time. Cross margin lets winners help losers but puts everything at risk. Basket margin sits in between."
    >
      <div className="grid gap-4 lg:grid-cols-3">
        {modes.map((mode) => (
          <article
            key={mode.name}
            className={cn(
              "flex flex-col gap-6 rounded-2xl border border-border bg-surface p-5",
              mode.featured && "border-primary/40 shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_7%,transparent)]",
            )}
          >
            <div>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-lg font-semibold tracking-[-0.02em]">{mode.name} margin</h3>
                <span className={cn("text-[12px] font-medium", mode.tone)}>{mode.verdict}</span>
              </div>
              <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{mode.body}</p>
            </div>
            <div className="mt-auto">{mode.diagram}</div>
          </article>
        ))}
      </div>
    </Section>
  );
}
