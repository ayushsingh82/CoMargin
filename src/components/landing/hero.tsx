import { Check, ChevronRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { Contours } from "./contours";
import { ArrowCircle, PillLink } from "./section";

const step = (index: number) => ({ "--i": index }) as CSSProperties;

const checks = ["Two legs, one margin pool", "TP/SL per leg and per basket", "Every basket is a Solana account"];

const stack = ["Solana", "Anchor", "Pyth Network", "TradingView", "Rare UI", "Aceternity UI"];

export function Hero() {
  return (
    <section className="relative isolate overflow-hidden px-5 pb-12 pt-36 md:pt-44">
      <div aria-hidden className="absolute inset-0 -z-10">
        <Contours className="[mask-image:radial-gradient(75%_70%_at_50%_42%,rgb(0_0_0/0.35),#000_72%,transparent_100%)]" />
        <div className="absolute left-1/2 top-[18%] h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)] blur-2xl" />
        <div className="absolute left-[6%] top-[52%] size-[340px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--leg-a)_26%,transparent),transparent)] blur-2xl" />
        <div className="absolute right-[6%] top-[40%] size-[360px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--leg-b)_24%,transparent),transparent)] blur-2xl" />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-background" />
      </div>

      <div className="stagger mx-auto flex max-w-5xl flex-col items-center text-center">
        <div style={step(0)}>
          <Link href="/app" className="group block rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/60">
            <LiquidGlass radius={999} bevelDepth={8} scale={22} aberration={2} contentClassName="flex h-9 items-center gap-2.5 pl-2 pr-3.5 text-[13.5px]">
              <Image src="/tokens/sol.png" alt="" width={20} height={20} className="size-5 rounded-full" />
              <span aria-hidden className="h-3.5 w-px bg-border-strong" />
              <span className="font-medium text-foreground">Live on Solana devnet</span>
              <ChevronRight className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </LiquidGlass>
          </Link>
        </div>

        <h1
          style={step(1)}
          className="mt-7 text-[46px] font-semibold leading-[1.02] tracking-[-0.05em] text-balance sm:text-[64px] lg:text-[80px]"
        >
          Positions that
          <br />
          back each other up
        </h1>

        <p
          style={step(2)}
          className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-muted-foreground text-pretty md:text-[19px]"
        >
          Isolated margin, but for a basket. Two legs share one margin pool, so profit on one keeps the other
          alive, while the rest of your account stays out of reach.
        </p>

        <div style={step(3)} className="mt-9 flex flex-wrap items-center justify-center gap-3">
          <div className="flex items-center gap-1">
            <PillLink href="/app">Launch app</PillLink>
            <ArrowCircle href="/app" label="Launch app" variant="solid" />
          </div>
          <PillLink href="#compare" variant="outline">
            See the difference
          </PillLink>
        </div>

        <ul style={step(4)} className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2">
          {checks.map((label) => (
            <li key={label} className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
              <Check className="size-3.5 text-long" strokeWidth={2.5} />
              {label}
            </li>
          ))}
        </ul>
      </div>

      <div className="mx-auto mt-20 max-w-[980px] md:mt-28">
        <LiquidGlass
          radius={999}
          bevelDepth={10}
          scale={28}
          aberration={2}
          className="max-md:!rounded-3xl"
          contentClassName="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-3.5 md:justify-between"
        >
          <span className="font-mono text-[11px] uppercase tracking-[0.16em] text-faint">Built with</span>
          {stack.map((name) => (
            <span key={name} className="text-[15px] font-semibold tracking-[-0.02em] text-foreground/75">
              {name}
            </span>
          ))}
        </LiquidGlass>
      </div>
    </section>
  );
}
