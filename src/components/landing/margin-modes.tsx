import type { ReactNode } from "react";
import FluidOrb from "@/components/rareui/fluid-orb";
import { TokenIcon } from "@/components/ui/token-icon";
import { cn } from "@/lib/utils";
import { Section, SoftCard, Tag } from "./section";

const W = 1000;
const H = 440;
const CX = 500;
const CY = 440;

const rings = [
  { r: 190, name: "Isolated", reach: "1 position" },
  { r: 300, name: "Basket", reach: "Your pick" },
  { r: 410, name: "Cross", reach: "Everything" },
];

const at = (r: number, degrees: number) => {
  const radians = (degrees * Math.PI) / 180;
  return { x: CX + r * Math.cos(radians), y: CY - r * Math.sin(radians) };
};

const arc = (r: number, from: number, to: number) => {
  const start = at(r, from);
  const end = at(r, to);
  return `M${start.x.toFixed(1)} ${start.y.toFixed(1)} A${r} ${r} 0 0 1 ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
};

const planets = [
  { symbol: "BTC", r: 190, angle: 132, size: 34 },
  { symbol: "SOL", r: 300, angle: 118, size: 40, basket: true },
  { symbol: "ETH", r: 300, angle: 66, size: 40, basket: true },
  // { symbol: "SOL/USDC", r: 410, angle: 158, size: 32 },
  // { symbol: "ETH/USDC", r: 410, angle: 34, size: 32 },
  { symbol: "BTC", r: 410, angle: 96, size: 30 },
];

function Orbit() {
  return (
    <div className="relative mx-auto aspect-[1000/440] w-full max-w-[1000px] overflow-hidden">
      <div
        aria-hidden
        className="absolute bottom-0 left-1/2 aspect-square w-[52%] -translate-x-1/2 translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)] blur-xl"
      />
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full">
        {rings.map((ring, index) => (
          <path
            key={ring.name}
            d={arc(ring.r, 180, 0)}
            fill="none"
            className={index === 1 ? "stroke-border-strong" : "stroke-border"}
            strokeWidth={1.25}
          />
        ))}
        {Array.from({ length: 37 }, (_, index) => {
          const angle = 180 - index * 5;
          const inner = at(410, angle);
          const outer = at(index % 3 === 0 ? 424 : 418, angle);
          return (
            <line
              key={index}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              className={index % 3 === 0 ? "stroke-border-strong" : "stroke-border"}
            />
          );
        })}
        {Array.from({ length: 13 }, (_, index) => {
          const point = at(190, 180 - index * 15);
          return <circle key={index} cx={point.x} cy={point.y} r={1.6} className="fill-border-strong" />;
        })}
        <path d={arc(300, 118, 66)} fill="none" className="stroke-primary" strokeWidth={6} strokeLinecap="round" opacity={0.16} />
        <path d={arc(300, 118, 66)} fill="none" className="flow-dash stroke-primary" strokeWidth={1.75} />
        {rings.map((ring) => (
          <g key={ring.name} className="font-mono text-[11px] uppercase tracking-[0.16em] max-sm:hidden">
            <text x={CX - ring.r + 12} y={CY - 12} className={ring.name === "Basket" ? "fill-primary" : "fill-faint"}>
              {ring.name}
            </text>
            <text x={CX + ring.r - 12} y={CY - 12} textAnchor="end" className="fill-faint">
              {ring.reach}
            </text>
          </g>
        ))}
      </svg>

      {planets.map((planet, index) => {
        const point = at(planet.r, planet.angle);
        return (
          <span
            key={`${planet.symbol}-${index}`}
            className={cn(
              "glass-flat absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full",
              planet.basket && "ring-1 ring-primary/40",
            )}
            style={{
              left: `${(point.x / W) * 100}%`,
              top: `${(point.y / H) * 100}%`,
              width: `${((planet.size + 14) / W) * 100}%`,
              aspectRatio: "1",
            }}
          >
            <TokenIcon symbol={planet.symbol} size={planet.size} className="!size-[72%]" />
          </span>
        );
      })}

      <div className="absolute bottom-0 left-1/2 aspect-square w-[18%] -translate-x-1/2 translate-y-1/2">
        <FluidOrb size={240} color="#7d6cf2" style={{ width: "100%", height: "100%" }} />
      </div>
    </div>
  );
}

function Chip({ symbol, dim }: { symbol: string; dim?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-background/70 py-1 pl-1 pr-2.5 text-[11.5px] font-medium",
        dim && "opacity-45",
      )}
    >
      <TokenIcon symbol={symbol} size={16} />
      {symbol}
    </span>
  );
}

function Pool({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl px-3 py-2 text-center font-mono text-[11px]", className)}>{children}</div>;
}

function Wire({ className }: { className?: string }) {
  return <span aria-hidden className={cn("mx-auto block h-4 w-px bg-border-strong", className)} />;
}

function IsolatedDiagram() {
  return (
    <div className="grid grid-cols-2 gap-3">
      {["SOL", "ETH"].map((symbol) => (
        <div key={symbol} className="flex flex-col items-center rounded-2xl border border-dashed border-border-strong p-3">
          <Chip symbol={symbol} />
          <Wire />
          <Pool className="w-full bg-surface-2 text-muted-foreground">$50 alone</Pool>
        </div>
      ))}
    </div>
  );
}

function CrossDiagram() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-short/40 p-3">
      <div className="flex flex-wrap justify-center gap-1.5">
        <Chip symbol="SOL" />
        <Chip symbol="ETH" />
        <Chip symbol="BTC" />
      </div>
      <Wire className="bg-short/40" />
      <Pool className="w-full bg-short/10 text-short">Whole account at risk</Pool>
    </div>
  );
}

function BasketDiagram() {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-3">
      <div className="flex flex-col items-center rounded-2xl border border-primary/50 bg-primary/5 p-3">
        <div className="flex gap-1.5">
          <Chip symbol="SOL" />
          <Chip symbol="ETH" />
        </div>
        <Wire className="bg-primary/50" />
        <Pool className="w-full bg-primary/12 text-primary">$100 shared</Pool>
      </div>
      <div className="flex flex-col items-center justify-end rounded-2xl border border-dashed border-border-strong p-3">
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
    tone: "muted" as const,
    verdict: "Safe, but stubborn",
    body: "Each position stands alone. A winner can't help a loser, so one bad leg is liquidated even when the trade as a whole is fine.",
    diagram: <IsolatedDiagram />,
  },
  {
    name: "Cross",
    tone: "short" as const,
    verdict: "Flexible, but all or nothing",
    body: "Every position shares the whole account. Winners support losers, but one bad trade can drain everything you hold.",
    diagram: <CrossDiagram />,
  },
  {
    name: "Basket",
    tone: "primary" as const,
    verdict: "The middle path",
    body: "You choose which positions back each other. They share margin with each other and nothing else, so the rest of your account is untouched.",
    diagram: <BasketDiagram />,
    featured: true,
  },
];

export function MarginModes() {
  return (
    <Section
      id="modes"
      title="Three ways to hold margin"
      lede="The question is how far a bad trade can reach. Isolated stops at one position, cross reaches your whole account. A basket stops at the legs you picked."
    >
      <Orbit />
      <div className="mt-10 grid gap-4 lg:grid-cols-3">
        {modes.map((mode) => (
          <SoftCard
            key={mode.name}
            className={cn(
              "flex flex-col gap-6 p-6",
              mode.featured && "border-primary/40 shadow-[0_0_0_4px_color-mix(in_oklab,var(--primary)_8%,transparent)]",
            )}
          >
            <div>
              <Tag tone={mode.tone}>{mode.name}</Tag>
              <h3 className="mt-5 text-[22px] font-semibold tracking-[-0.03em]">{mode.verdict}</h3>
              <p className="mt-2 text-[14.5px] leading-relaxed text-muted-foreground">{mode.body}</p>
            </div>
            <div className="mt-auto">{mode.diagram}</div>
          </SoftCard>
        ))}
      </div>
    </Section>
  );
}
