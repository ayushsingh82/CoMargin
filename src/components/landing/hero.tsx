import { ArrowRight, Layers, ShieldCheck, Zap } from "lucide-react";
import type { CSSProperties } from "react";
import { ButtonLink } from "@/components/ui/button";
import { HeroVisual } from "./hero-visual";

const step = (index: number) => ({ "--i": index }) as CSSProperties;

const chips = [
  { icon: Layers, label: "Shared margin, two legs" },
  { icon: ShieldCheck, label: "TP/SL per leg and per basket" },
  { icon: Zap, label: "Pyth oracle prices" },
];

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden">
      <div aria-hidden className="grid-fade absolute inset-0 -z-10 opacity-70" />
      <div
        aria-hidden
        className="absolute left-1/2 top-[-280px] -z-10 h-[560px] w-[980px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)]"
      />
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 pb-20 pt-14 md:pt-20 lg:grid-cols-[1.02fr_1fr] lg:gap-10 lg:pb-28">
        <div className="stagger">
          <p style={step(0)} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-[12px] text-muted-foreground">
            <span className="size-1.5 animate-live rounded-full bg-long" />
            Basket margin perps, built on Solana
          </p>
          <h1
            style={step(1)}
            className="mt-6 max-w-[13ch] text-[44px] font-semibold leading-[1.02] tracking-[-0.045em] text-balance sm:text-6xl lg:text-[68px]"
          >
            Positions that back each other up.
          </h1>
          <p
            style={step(2)}
            className="mt-6 max-w-[52ch] text-[17px] leading-relaxed text-muted-foreground text-pretty"
          >
            Isolated margin, but for a basket. Group the trades that belong together: they share
            margin with each other and nothing else, so one leg’s profit keeps the other alive
            while the rest of your account stays safe.
          </p>
          <div style={step(3)} className="mt-8 flex flex-wrap items-center gap-3">
            <ButtonLink href="/app" size="lg" className="pr-4">
              Launch app
              <ArrowRight className="size-4" />
            </ButtonLink>
            <ButtonLink href="#compare" size="lg" variant="outline">
              See the difference
            </ButtonLink>
          </div>
          <ul style={step(4)} className="mt-10 flex flex-wrap gap-x-5 gap-y-2.5">
            {chips.map(({ icon: Icon, label }) => (
              <li key={label} className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
                <Icon className="size-3.5 text-primary" />
                {label}
              </li>
            ))}
          </ul>
        </div>
        <HeroVisual />
      </div>
    </section>
  );
}
