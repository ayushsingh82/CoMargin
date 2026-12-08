"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useEffect, useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { Contours } from "@/components/landing/contours";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import {
  ArchitectureDiagram,
  art,
  ExampleDiagram,
  LifecycleDiagram,
  MarginModesDiagram,
  PoolDemo,
  RoadmapDiagram,
} from "./diagrams";

// The bottom-right corner (roughly 340 × 220) is left empty for the presenter's camera.
const WIDTH = 1280;
const HEIGHT = 720;

function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 text-[15px] text-muted-foreground">
      <Check className="size-4 text-long" strokeWidth={2.5} />
      {children}
    </span>
  );
}

const Chips = ({ items }: { items: string[] }) => (
  <div className="flex justify-center gap-8">
    {items.map((item) => (
      <Chip key={item}>{item}</Chip>
    ))}
  </div>
);

/** Everything is centred; `note` is narrow enough to stop short of the camera. */
function Slide({ kicker, title, note, children }: { kicker: string; title: string; note: ReactNode; children: ReactNode }) {
  return (
    <>
      <header className="absolute inset-x-0 top-[94px] text-center">
        <p className="font-mono text-[12px] uppercase tracking-[0.18em] text-primary">{kicker}</p>
        <h2 className="mt-2 text-[40px] font-semibold leading-[1.08] tracking-[-0.045em]">{title}</h2>
      </header>
      <div className="absolute left-20 top-[190px]">{children}</div>
      <div className="absolute left-1/2 top-[520px] flex w-[580px] -translate-x-1/2 justify-center text-center text-[17px] leading-relaxed text-muted-foreground">
        <div className="text-balance">{note}</div>
      </div>
    </>
  );
}

/** One line per press on the math slide. */
const mathNotes: ReactNode[] = [
  "Put in $100 at 3x: $150 of SOL and $150 of ETH.",
  "SOL goes up 50%. ETH goes down 40%.",
  "Added together you are $15 in profit, so nothing is liquidated.",
  <>
    Isolated margin would have liquidated ETH at <span className="text-short">−30%</span>.
    <br />
    The basket keeps it open, so it can still recover.
  </>,
];

/** One line per press on the architecture slide. */
const tradeNotes = [
  "1. You sign in the terminal. The program moves your USDC into the vault.",
  "2. It reads the price on chain, and rejects stale or wrong feeds.",
  "3. Your basket is saved as its own account on Solana.",
  "4. A keeper watches prices and asks to liquidate or take profit. The program re-checks.",
  "5. When the basket closes, the vault pays what is left back to your wallet.",
];

/** One line per press on the on-chain slide. */
const lifeNotes = [
  "Opening creates one account that holds your margin and both legs.",
  "While it is open, you can protect it or take some money off.",
  "It ends one of three ways. The program re-checks every call, so a keeper cannot cheat.",
];

const working = [
  ["Open a basket", "two tokens, one margin"],
  ["Live liquidation prices", "move with both legs"],
  ["TP/SL and partial close", "per leg or basket"],
  ["Keeper bot", "liquidates and triggers"],
  ["Oracle prices", "Pyth: SOL, ETH, BTC"],
  ["Tested", "11 integration tests"],
];

type SlideDef = { id: string; steps?: number; body: ReactNode | ((step: number) => ReactNode) };

const stepsOf = (i: number) => slides[i].steps ?? 1;

const slides: SlideDef[] = [
  {
    id: "Intro",
    body: (
      <div className="absolute inset-x-0 top-[104px] flex flex-col items-center text-center">
        <LiquidGlass radius={999} bevelDepth={8} scale={22} aberration={2} contentClassName="flex h-9 items-center gap-2.5 pl-2 pr-4 text-[14px]">
          <Image src="/tokens/sol.png" alt="" width={20} height={20} className="size-5 rounded-full" />
          <span aria-hidden className="h-3.5 w-px bg-border-strong" />
          <span className="font-medium">Live on Solana devnet</span>
        </LiquidGlass>
        <h1 className="mt-6 text-[76px] font-semibold leading-[1.02] tracking-[-0.05em]">
          Positions that
          <br />
          back each other up
        </h1>
        <p className="mt-5 max-w-[80ch] text-[20px] leading-relaxed text-muted-foreground">
          Basket margin perps on Solana. A technical walkthrough of how we built CoMargin.
        </p>
        <div className="mt-6">
          <Chips items={["Two legs, one margin pool", "TP/SL per leg and per basket", "Every basket is a Solana account"]} />
        </div>
        <div className="mt-10">
          <PoolDemo />
        </div>
      </div>
    ),
  },
  {
    id: "The idea",
    body: (
      <Slide kicker="The idea" title="A margin mode between isolated and cross" note="Trade-off: if both legs crash together, the whole basket is liquidated. The rest of the account is untouched.">
        <MarginModesDiagram />
      </Slide>
    ),
  },
  {
    id: "Math",
    steps: mathNotes.length,
    body: (step) => (
      <Slide kicker="The math" title="One example: $100, two tokens" note={mathNotes[step]}>
        <ExampleDiagram step={Math.min(step, 2)} />
      </Slide>
    ),
  },
  {
    id: "Architecture",
    steps: tradeNotes.length,
    body: (step) => (
      <Slide kicker="Architecture" title="Follow one trade" note={tradeNotes[step]}>
        <ArchitectureDiagram step={step} />
      </Slide>
    ),
  },
  {
    id: "Program",
    steps: lifeNotes.length,
    body: (step) => (
      <Slide kicker="On chain" title="Life of a basket" note={lifeNotes[step]}>
        <LifecycleDiagram step={step} />
      </Slide>
    ),
  },
  {
    id: "What works",
    body: (
      <Slide
        kicker="What works"
        title="Live on Solana devnet today"
        note={
          <span className="font-mono text-[13px]">
            co-margin.vercel.app · program BfFYcH…JSvTE2bZ
            <br />
            <span className="text-faint">table shown with the demo account</span>
          </span>
        }
      >
        <div className="flex w-[1120px] flex-col items-center gap-3">
          {/* A crop of the positions table from the 2880 × 1800 terminal screenshot, large enough to read on video. */}
          <figure className="relative h-[182px] w-[900px] overflow-hidden rounded-[14px] border border-primary/70 shadow-[0_24px_70px_-30px_rgb(0_0_0/0.9)]">
            <Image
              src="/landing/comargin-terminal-dark.webp"
              alt="Positions table showing a SOL and ETH basket with live liquidation prices"
              width={1193}
              height={746}
              unoptimized
              className="absolute left-0 top-[-532px] h-[746px] w-[1193px] max-w-none"
            />
          </figure>
          <ul className="grid w-full grid-cols-3 gap-3">
            {working.map(([title, detail]) => (
              <li key={title} className="flex h-[52px] items-center gap-3 rounded-[12px] border border-long/40 bg-card/90 px-4">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-long text-background">
                  <Check className="size-4" strokeWidth={3} />
                </span>
                <span className="leading-tight">
                  <span className="block text-[16px] font-semibold">{title}</span>
                  <span className="block text-[12.5px] text-muted-foreground">{detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Slide>
    ),
  },
  {
    id: "Next",
    body: (
      <Slide
        kicker="Next"
        title="From demo to product"
        note={
          <div className="flex items-center gap-3">
            <LogoMark className="size-8 shrink-0" />
            <p className="whitespace-nowrap text-[15px] text-foreground">
              co-margin.vercel.app <span className="text-muted-foreground">· github.com/ayushsingh82/CoMargin</span>
            </p>
          </div>
        }
      >
        <RoadmapDiagram />
      </Slide>
    ),
  },
];

export function Deck() {
  const [{ index, step }, setPosition] = useState({ index: 0, step: 0 });
  const [scale, setScale] = useState(1);
  // Move through a slide's steps first, then on to the next slide.
  const go = (direction: 1 | -1) =>
    setPosition((current) => {
      const next = current.step + direction;
      if (next >= 0 && next < stepsOf(current.index)) return { ...current, step: next };
      const target = current.index + direction;
      if (target < 0 || target >= slides.length) return current;
      return { index: target, step: direction === 1 ? 0 : stepsOf(target) - 1 };
    });

  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT));
    const onKey = (event: KeyboardEvent) => {
      if (["ArrowRight", "ArrowDown", " ", "PageDown", "Enter"].includes(event.key)) {
        event.preventDefault();
        go(1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(event.key)) {
        event.preventDefault();
        go(-1);
      } else if (event.key === "Home") setPosition({ index: 0, step: 0 });
      else if (event.key === "f") {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen();
      }
    };
    // Load every token logo up front, so none is still missing when its slide appears.
    for (const src of Object.values(art)) new window.Image().src = src;
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <main className="dark fixed inset-0 isolate cursor-pointer overflow-hidden bg-background font-display text-foreground [color-scheme:dark]" onClick={() => go(1)}>
      {/* Same backdrop as the landing page hero. */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <Contours className="[mask-image:radial-gradient(75%_70%_at_50%_45%,rgb(0_0_0/0.25),#000_75%,transparent_100%)]" />
        <div className="absolute left-1/2 top-[16%] h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)] blur-2xl" />
        <div className="absolute left-[4%] top-[55%] size-[360px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--leg-a)_26%,transparent),transparent)] blur-2xl" />
        <div className="absolute right-[4%] top-[38%] size-[380px] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--leg-b)_24%,transparent),transparent)] blur-2xl" />
      </div>

      <section
        aria-label={`Slide ${index + 1} of ${slides.length}`}
        className="absolute left-1/2 top-1/2"
        style={{ width: WIDTH, height: HEIGHT, transform: `translate(-50%, -50%) scale(${scale})` }}
      >
        <Logo size="lg" className="absolute left-10 top-7" />
        <div key={slides[index].id}>
          {(() => {
            const { body } = slides[index];
            return typeof body === "function" ? body(step) : body;
          })()}
        </div>
        <p className="absolute bottom-5 left-1/2 -translate-x-1/2 font-mono text-[12px] text-faint">
          {index + 1} / {slides.length}
        </p>
      </section>
    </main>
  );
}
