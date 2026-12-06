import type { ReactNode } from "react";
import { isolatedLiquidationPrice, LEVERAGE, legLiquidationPrice, MMR, type PricedLeg } from "@/lib/basketMath";
import { site } from "@/lib/site";
import { ArrowCircle, Section, SoftCard, Tag } from "./section";

const label = "fill-faint font-mono text-[10px] uppercase tracking-[0.14em]";
const value = "fill-foreground font-mono text-[13px] font-medium";

function SharedMarginDiagram() {
  return (
    <svg viewBox="0 0 480 240" className="h-auto w-full" role="img" aria-label="Two legs of 50 dollars each feeding one 100 dollar pool">
      {[
        { x: 40, symbol: "SOL", logo: "/tokens/sol.png", name: "LEG A" },
        { x: 290, symbol: "ETH", logo: "/tokens/eth.svg", name: "LEG B" },
      ].map((leg) => (
        <g key={leg.symbol}>
          <rect x={leg.x} y={24} width={150} height={58} rx={14} className="fill-background/60 stroke-border-strong" />
          <image href={leg.logo} x={leg.x + 14} y={39} width={28} height={28} />
          <text x={leg.x + 52} y={47} className={label}>
            {leg.name}
          </text>
          <text x={leg.x + 52} y={66} className={value}>
            {leg.symbol} · $50
          </text>
        </g>
      ))}
      <path d="M115 82 C115 122 200 112 200 156" fill="none" className="flow-dash stroke-primary" strokeWidth={1.5} />
      <path d="M365 82 C365 122 280 112 280 156" fill="none" className="flow-dash stroke-primary" strokeWidth={1.5} />
      <circle cx={115} cy={82} r={3} className="fill-primary" />
      <circle cx={365} cy={82} r={3} className="fill-primary" />
      <rect x={140} y={156} width={200} height={60} rx={16} className="fill-primary/10 stroke-primary" strokeWidth={1.25} />
      <text x={240} y={180} textAnchor="middle" className={label}>
        Shared pool
      </text>
      <text x={240} y={201} textAnchor="middle" className="fill-primary font-mono text-[15px] font-semibold">
        $100
      </text>
    </svg>
  );
}

const toX = (price: number) => 30 + (price / 2200) * 420;

const SOL = { entry: 100, size: (50 * LEVERAGE) / 100 };
const ETH = { entry: 2000, size: (50 * LEVERAGE) / 2000 };
const basketLiq = (solPrice: number) => {
  const legs: PricedLeg[] = [
    { ...SOL, price: solPrice },
    { ...ETH, price: ETH.entry },
  ];
  return Math.round(legLiquidationPrice({ side: "long", margin: 100, legs }, 1) ?? 0);
};
const LIQ = {
  isolated: Math.round(isolatedLiquidationPrice("long", ETH, 50) ?? 0),
  before: basketLiq(SOL.entry),
  after: basketLiq(SOL.entry * 1.2),
};
const usd = (amount: number) => `$${amount.toLocaleString("en-US")}`;

function MovingLiquidationDiagram() {
  const marks = [
    { price: LIQ.after, name: "Now", tone: "fill-primary", line: "stroke-primary", strong: true },
    { price: LIQ.before, name: "Before", tone: "fill-primary/60", line: "stroke-primary/50" },
    { price: LIQ.isolated, name: "Isolated", tone: "fill-faint", line: "stroke-faint", dashed: true },
    { price: ETH.entry, name: "Entry", tone: "fill-foreground", line: "stroke-foreground" },
  ];
  return (
    <svg viewBox="0 0 480 240" className="h-auto w-full" role="img" aria-label={`ETH liquidation price moving from ${usd(LIQ.before)} to ${usd(LIQ.after)} after SOL gains 20 percent`}>
      <text x={30} y={40} className={label}>
        ETH liquidation price
      </text>
      <g transform="translate(336 22)">
        <rect width={114} height={28} rx={14} className="fill-long/10 stroke-long/40" />
        <polyline points="12,19 22,15 30,17 40,9 48,11" fill="none" className="stroke-long" strokeWidth={1.5} strokeLinecap="round" />
        <text x={56} y={18} className="fill-long font-mono text-[11px] font-semibold">
          SOL +20%
        </text>
      </g>
      <defs>
        <marker id="how-arrow" viewBox="0 0 8 8" refX={6} refY={4} markerWidth={7} markerHeight={7} orient="auto-start-reverse">
          <path d="M0 0 L8 4 L0 8 Z" className="fill-primary" />
        </marker>
      </defs>
      <path
        d={`M${toX(LIQ.before)} 150 C${toX(LIQ.before) - 12} 104 ${toX(LIQ.after) + 12} 104 ${toX(LIQ.after) + 2} 146`}
        fill="none"
        className="stroke-primary"
        strokeWidth={1.5}
        markerEnd="url(#how-arrow)"
      />
      <text x={(toX(LIQ.before) + toX(LIQ.after)) / 2} y={100} textAnchor="middle" className="fill-primary font-mono text-[10px] font-medium">
        -{usd(LIQ.before - LIQ.after)}
      </text>
      <line x1={30} x2={450} y1={160} y2={160} className="stroke-border-strong" />
      {marks.map((mark) => (
        <g key={mark.name}>
          <line
            x1={toX(mark.price)}
            x2={toX(mark.price)}
            y1={mark.strong ? 144 : 150}
            y2={170}
            className={mark.line}
            strokeWidth={mark.strong ? 2 : 1.25}
            strokeDasharray={mark.dashed ? "3 3" : undefined}
          />
          <text x={toX(mark.price)} y={190} textAnchor="middle" className={label}>
            {mark.name}
          </text>
          <text x={toX(mark.price)} y={207} textAnchor="middle" className={`${mark.tone} font-mono text-[12px] font-medium`}>
            {usd(mark.price)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function OneCheckDiagram() {
  const equity = "M30 70 C70 62 92 96 130 92 S190 128 228 122 S288 150 320 146 S372 116 406 104 S440 96 450 92";
  return (
    <svg viewBox="0 0 480 240" className="h-auto w-full" role="img" aria-label="Basket equity line staying above the maintenance margin line">
      <defs>
        <linearGradient id="how-equity" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="[stop-color:var(--primary)] [stop-opacity:0.22]" />
          <stop offset="1" className="[stop-color:var(--primary)] [stop-opacity:0]" />
        </linearGradient>
      </defs>
      <rect x={30} y={180} width={420} height={36} className="fill-short/8" />
      <text x={440} y={204} textAnchor="end" className="fill-short/80 font-mono text-[10px] uppercase tracking-[0.14em]">
        Liquidation zone
      </text>
      <path d={`${equity} L450 180 L30 180 Z`} fill="url(#how-equity)" />
      <path d={equity} fill="none" className="stroke-primary" strokeWidth={2} strokeLinecap="round" />
      <line x1={30} x2={450} y1={180} y2={180} className="stroke-short" strokeWidth={1.25} strokeDasharray="5 4" />
      <text x={30} y={40} className={label}>
        Equity = margin + PnL
      </text>
      <text x={30} y={172} className="fill-short font-mono text-[10px] uppercase tracking-[0.14em]">
        Maintenance · {MMR * 100}% of size
      </text>
      <circle cx={450} cy={92} r={9} className="fill-primary/20" />
      <circle cx={450} cy={92} r={4} className="fill-primary" />
    </svg>
  );
}

function KeeperDiagram() {
  const ticks = [0, 3, 6, 9, 12, 15, 18];
  const events = [
    { at: 6, text: "TP · SOL", tone: "long", width: 72 },
    { at: 12, text: "SL · BASKET", tone: "short", width: 92 },
    { at: 18, text: "LIQ CHECK", tone: "muted", width: 80 },
  ] as const;
  const x = (second: number) => 44 + (second / 18) * 372;
  const tones = {
    long: { rect: "fill-long/10 stroke-long/50", text: "fill-long", line: "stroke-long/60" },
    short: { rect: "fill-short/10 stroke-short/50", text: "fill-short", line: "stroke-short/60" },
    muted: { rect: "fill-background/60 stroke-border-strong", text: "fill-muted-foreground", line: "stroke-border-strong" },
  };
  return (
    <svg viewBox="0 0 480 240" className="h-auto w-full" role="img" aria-label="Keeper timeline checking every basket every 3 seconds">
      <text x={40} y={40} className={label}>
        yarn keeper · every 3s
      </text>
      {events.map((event) => {
        const tone = tones[event.tone];
        return (
          <g key={event.text}>
            <line x1={x(event.at)} x2={x(event.at)} y1={106} y2={150} className={tone.line} strokeDasharray="2 3" />
            <rect x={x(event.at) - event.width / 2} y={78} width={event.width} height={28} rx={14} className={tone.rect} />
            <text x={x(event.at)} y={96} textAnchor="middle" className={`${tone.text} font-mono text-[10.5px] font-semibold tracking-[0.06em]`}>
              {event.text}
            </text>
          </g>
        );
      })}
      <line x1={44} x2={416} y1={150} y2={150} className="stroke-border-strong" />
      {ticks.map((second) => (
        <g key={second}>
          <line x1={x(second)} x2={x(second)} y1={145} y2={155} className="stroke-border-strong" />
          <text x={x(second)} y={178} textAnchor="middle" className={label}>
            {second}s
          </text>
        </g>
      ))}
      <g className="keeper-scan">
        <circle cx={44} cy={150} r={10} className="fill-primary/15" />
        <circle cx={44} cy={150} r={4.5} className="fill-primary" />
      </g>
    </svg>
  );
}

const cards: {
  tag: string;
  title: string;
  body: string;
  diagram: ReactNode;
  href: string;
  cta: string;
}[] = [
  {
    tag: "Shared margin",
    title: "Two legs, one pool",
    body: `Deposit once and split it across two tokens. Both legs trade at ${LEVERAGE}x and draw on the same balance.`,
    diagram: <SharedMarginDiagram />,
    href: "/app",
    cta: "Open a basket",
  },
  {
    tag: "Moving liquidation",
    title: "A winner protects a loser",
    body: `Profit on one leg becomes margin for the other. With SOL up 20%, ETH's liquidation price drops from ${usd(LIQ.before)} to ${usd(LIQ.after)}.`,
    diagram: <MovingLiquidationDiagram />,
    href: "#compare",
    cta: "Try the comparison",
  },
  {
    tag: "One check",
    title: "Liquidated only as a whole",
    body: "The basket tracks one number, margin plus the PnL of every leg, and is closed only when it drops below maintenance.",
    diagram: <OneCheckDiagram />,
    href: `${site.repo}/blob/main/src/lib/basket/basketMath.ts`,
    cta: "Read the math",
  },
  {
    tag: "Keeper",
    title: "Exits that fire on their own",
    body: "A keeper bot reads every open basket every 3 seconds and fires take-profit, stop-loss and liquidation on-chain.",
    diagram: <KeeperDiagram />,
    href: `${site.repo}/blob/main/anchor/keeper/keeper.ts`,
    cta: "Read the keeper",
  },
];

export function HowItWorks() {
  return (
    <Section
      id="how"
      title="How a basket works"
      lede="A basket is a small cross-margin account with a fence around it. Inside, legs back each other up. Outside, nothing is touched."
    >
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((card) => (
          <SoftCard key={card.tag} className="flex flex-col p-6 md:p-7">
            <Tag>{card.tag}</Tag>
            <div className="relative mt-4 overflow-hidden rounded-2xl border border-border/70 bg-background/50">
              <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,var(--glow),transparent)]" />
              <div className="relative">{card.diagram}</div>
            </div>
            <div className="mt-6 flex items-end justify-between gap-6">
              <div>
                <h3 className="text-[22px] font-semibold tracking-[-0.03em]">{card.title}</h3>
                <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-muted-foreground">{card.body}</p>
              </div>
              <ArrowCircle href={card.href} label={card.cta} size="md" />
            </div>
          </SoftCard>
        ))}
      </div>
    </Section>
  );
}
