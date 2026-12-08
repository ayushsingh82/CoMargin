import type { ReactNode } from "react";

type Tone = "default" | "primary" | "long" | "short" | "a" | "b";

const color: Record<Tone, string> = {
  default: "var(--border-strong, #3a3a42)",
  primary: "var(--primary)",
  long: "var(--long)",
  short: "var(--short)",
  a: "var(--leg-a)",
  b: "var(--leg-b)",
};

function Svg({ height, children, label }: { height: number; children: ReactNode; label: string }) {
  return (
    <svg viewBox={`0 0 1120 ${height}`} width={1120} height={height} role="img" aria-label={label}>
      <defs>
        <Round />
        <marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0L10 5L0 10z" fill="var(--primary)" />
        </marker>
      </defs>
      {children}
    </svg>
  );
}

function Text({
  x,
  y,
  children,
  size = 15,
  muted,
  bold,
  mono,
  anchor = "middle",
  fill,
}: {
  x: number;
  y: number;
  children: ReactNode;
  size?: number;
  muted?: boolean;
  bold?: boolean;
  mono?: boolean;
  anchor?: "start" | "middle" | "end";
  fill?: string;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontSize={size}
      fontWeight={bold ? 600 : 400}
      className={mono ? "font-mono" : undefined}
      fill={fill ?? (muted ? "var(--muted-foreground)" : "var(--foreground)")}
    >
      {children}
    </text>
  );
}

function Node({
  x,
  y,
  w,
  h,
  title,
  note,
  tone = "default",
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  note?: string;
  tone?: Tone;
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={14} fill="var(--card)" />
      <rect x={x} y={y} width={w} height={h} rx={14} fill={color[tone]} opacity={tone === "default" ? 0 : 0.1} />
      <rect x={x} y={y} width={w} height={h} rx={14} fill="none" stroke={color[tone]} strokeWidth={1.5} />
      <Text x={x + w / 2} y={y + h / 2 + (note ? -3 : 6)} size={18} bold>
        {title}
      </Text>
      {note && (
        <Text x={x + w / 2} y={y + h / 2 + 20} size={13} muted>
          {note}
        </Text>
      )}
    </g>
  );
}

function Edge({ d, both }: { d: string; both?: boolean }) {
  return (
    <path
      d={d}
      fill="none"
      stroke="var(--primary)"
      strokeWidth={2}
      markerEnd="url(#tip)"
      markerStart={both ? "url(#tip)" : undefined}
    />
  );
}

const Round = () => (
  <clipPath id="round" clipPathUnits="objectBoundingBox">
    <circle cx="0.5" cy="0.5" r="0.5" />
  </clipPath>
);

export const art = { SOL: "/tokens/sol.png", ETH: "/tokens/eth.svg", BTC: "/tokens/btc.svg", USDC: "/tokens/usdc.png" };
type Symbol = keyof typeof art;

function Token({ x, y, symbol, size = 24 }: { x: number; y: number; symbol: Symbol; size?: number }) {
  return (
    <g>
      <image href={art[symbol]} x={x - size / 2} y={y - size / 2} width={size} height={size} clipPath="url(#round)" />
      <circle cx={x} cy={y} r={size / 2} fill="none" stroke="rgb(255 255 255 / 0.45)" strokeWidth={1.25} />
    </g>
  );
}

/** Coins travelling along a path, evenly spaced. */
function Flow({ path, symbol = "USDC", count = 2, dur = 2.4, size = 26 }: { path: string; symbol?: Symbol; count?: number; dur?: number; size?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <g key={i}>
          <Token x={0} y={0} symbol={symbol} size={size} />
          {/* A negative begin starts each coin part way along, so none wait at the origin. */}
          <animateMotion path={path} dur={`${dur}s`} begin={`-${(i * dur) / count}s`} repeatCount="indefinite" />
        </g>
      ))}
    </>
  );
}

function Position({ x, y, label, tone }: { x: number; y: number; label: Symbol; tone: Tone }) {
  return (
    <g>
      <circle cx={x} cy={y} r={30} fill={color[tone]} opacity={0.18} />
      <circle cx={x} cy={y} r={30} fill="none" stroke={color[tone]} strokeWidth={2} />
      <Token x={x} y={y} symbol={label} size={46} />
      <Text x={x} y={y + 48} size={13} bold>
        {label}
      </Text>
    </g>
  );
}

function Wall({ x, y, w, h, tone, dashed }: { x: number; y: number; w: number; h: number; tone: Tone; dashed?: boolean }) {
  return (
    <rect x={x} y={y} width={w} height={h} rx={14} fill="none" stroke={color[tone]} strokeWidth={2} strokeDasharray={dashed ? "7 6" : undefined} />
  );
}

/** Which positions can lend margin to which. */
export function MarginModesDiagram() {
  const panels = [
    { x: 0, title: "Isolated", note: "Every position on its own", tone: "default" as Tone },
    { x: 385, title: "Basket", note: "You choose what is shared", tone: "primary" as Tone },
    { x: 770, title: "Cross", note: "The whole account is shared", tone: "short" as Tone },
  ];
  return (
    <Svg height={290} label="Isolated, basket and cross margin compared">
      {panels.map((panel) => (
        <g key={panel.title}>
          <rect x={panel.x} y={0} width={350} height={290} rx={18} fill="var(--card)" stroke={color[panel.tone]} strokeWidth={1.5} />
          <Text x={panel.x + 175} y={40} size={22} bold fill={panel.tone === "primary" ? "var(--primary)" : undefined}>
            {panel.title}
          </Text>
          <Text x={panel.x + 175} y={265} size={14} muted>
            {panel.note}
          </Text>
        </g>
      ))}

      {[
        { x: 25, label: "SOL" as const, tone: "a" as Tone },
        { x: 130, label: "ETH" as const, tone: "b" as Tone },
        { x: 235, label: "BTC" as const, tone: "default" as Tone },
      ].map((p) => (
        <g key={p.label}>
          <Wall x={p.x} y={95} w={90} h={110} tone="default" />
          <Position x={p.x + 45} y={150} label={p.label} tone={p.tone} />
        </g>
      ))}

      <Wall x={405} y={85} w={205} h={140} tone="primary" dashed />
      <Position x={460} y={150} label="SOL" tone="a" />
      <Position x={555} y={150} label="ETH" tone="b" />
      <Edge d="M494 150H521" both />
      <Flow path="M460 108Q507 80 555 108" count={2} dur={2} />
      <Flow path="M555 192Q507 214 460 192" count={1} dur={2} />
      <Text x={507} y={240} size={12} mono fill="var(--primary)">
        one pool
      </Text>
      <Wall x={625} y={95} w={90} h={110} tone="default" />
      <Position x={670} y={150} label="BTC" tone="default" />

      <Wall x={795} y={85} w={300} h={140} tone="short" dashed />
      <Position x={850} y={150} label="SOL" tone="a" />
      <Position x={945} y={150} label="ETH" tone="b" />
      <Position x={1040} y={150} label="BTC" tone="default" />
      <Edge d="M884 150H911" both />
      <Edge d="M979 150H1006" both />
      <Flow path="M850 108Q945 70 1040 108" count={3} dur={2.6} />
    </Svg>
  );
}

/** One worked example, revealed a column at a time (step 0, 1, 2). */
export function ExampleDiagram({ step }: { step: number }) {
  const titles = ["You open", "Prices move", "One check"];
  const x = (i: number) => i * 390;
  return (
    <Svg height={310} label="SOL up 50% and ETH down 40% leaves a $100 basket $15 in profit">
      {titles.map((title, i) => (
        <g key={title} opacity={step >= i ? 1 : 0.18} style={{ transition: "opacity 0.35s" }}>
          <rect x={x(i)} y={0} width={340} height={310} rx={18} fill="var(--card)" stroke={step === i ? "var(--primary)" : color.default} strokeWidth={step === i ? 2 : 1} />
          <circle cx={x(i) + 36} cy={36} r={16} fill="var(--primary)" />
          <Text x={x(i) + 36} y={42} size={16} bold fill="var(--background)">
            {i + 1}
          </Text>
          <Text x={x(i) + 64} y={43} size={20} bold anchor="start">
            {title}
          </Text>
        </g>
      ))}

      <g>
        <Token x={52} y={112} symbol="USDC" size={52} />
        <Text x={92} y={114} size={40} bold anchor="start">
          $100
        </Text>
        <Text x={94} y={138} size={14} muted anchor="start">
          your margin, at 3x
        </Text>
        {(["SOL", "ETH"] as const).map((symbol, i) => (
          <g key={symbol}>
            <rect x={24} y={170 + i * 62} width={292} height={52} rx={12} fill="var(--background)" />
            <Token x={54} y={196 + i * 62} symbol={symbol} size={32} />
            <Text x={80} y={202 + i * 62} size={17} bold anchor="start">
              {symbol}
            </Text>
            <Text x={298} y={202 + i * 62} size={19} bold anchor="end">
              $150
            </Text>
          </g>
        ))}
      </g>

      {step >= 1 && (
        <g>
          <Edge d="M344 155H386" />
          {[
            { symbol: "SOL" as const, move: "+50%", money: "+$75", fill: "var(--long)", y: 76 },
            { symbol: "ETH" as const, move: "−40%", money: "−$60", fill: "var(--short)", y: 192 },
          ].map((leg) => (
            <g key={leg.symbol}>
              <rect x={414} y={leg.y} width={292} height={96} rx={14} fill="var(--background)" />
              <Token x={456} y={leg.y + 48} symbol={leg.symbol} size={48} />
              <Text x={494} y={leg.y + 56} size={22} bold anchor="start" fill={leg.fill}>
                {leg.move}
              </Text>
              <Text x={688} y={leg.y + 60} size={32} bold anchor="end" fill={leg.fill}>
                {leg.money}
              </Text>
            </g>
          ))}
        </g>
      )}

      {step >= 2 && (
        <g>
          <Edge d="M734 155H776" />
          <Text x={950} y={88} size={15} mono muted>
            100 + 75 − 60
          </Text>
          <Text x={950} y={138} size={48} bold>
            $115
          </Text>
          <Text x={950} y={163} size={16} bold fill="var(--long)">
            net profit +$15
          </Text>
          <rect x={810} y={182} width={280} height={16} rx={8} fill="var(--background)" />
          <rect x={810} y={182} width={280} height={16} rx={8} fill="var(--long)" />
          <rect x={847} y={174} width={3} height={32} fill="var(--foreground)" />
          <Text x={950} y={228} size={14} muted>
            needs only $15.75 to stay open
          </Text>
          <rect x={810} y={246} width={280} height={44} rx={12} fill="var(--long)" />
          <Text x={950} y={275} size={19} bold fill="var(--background)">
            ✓ Basket stays open
          </Text>
        </g>
      )}
    </Svg>
  );
}

/** The path of one trade, revealed one numbered step at a time (0 to 4). */
export function ArchitectureDiagram({ step }: { step: number }) {
  // A part is hidden until its step, bright on it, and stays visible afterwards.
  const node = (at: number) => ({ opacity: step >= at ? 1 : 0.16, style: { transition: "opacity 0.35s" } });
  const link = (at: number, path: string, badge: [number, number], label: string, labelAt: [number, number], symbol?: Symbol) =>
    step >= at && (
      <g key={path} opacity={step === at ? 1 : 0.4}>
        <Edge d={path} />
        {step === at && symbol && <Flow path={path} symbol={symbol} count={2} dur={1.8} />}
        <circle cx={badge[0]} cy={badge[1]} r={13} fill="var(--primary)" />
        <Text x={badge[0]} y={badge[1] + 5} size={14} bold fill="var(--background)">
          {at + 1}
        </Text>
        <Text x={labelAt[0]} y={labelAt[1]} size={14} bold>
          {label}
        </Text>
      </g>
    );
  return (
    <Svg height={312} label="Trade path: wallet to program, oracle price, basket account, keeper, payout">
      <g {...node(0)}>
        <Node x={0} y={112} w={250} h={86} title="You" note="Trading terminal + wallet" />
        <Node x={300} y={232} w={240} h={78} title="Vault" note="Holds the USDC" tone="b" />
      </g>
      <Node x={430} y={112} w={260} h={86} title="CoMargin program" note="Checks everything" tone="primary" />
      <g {...node(1)}>
        <Node x={435} y={0} w={250} h={70} title="Oracle" note="Pyth price on chain" tone="a" />
      </g>
      <g {...node(2)}>
        <Node x={710} y={232} w={250} h={78} title="Basket account" note="Margin, 2 legs, TP/SL" />
      </g>
      <g {...node(3)}>
        <Node x={870} y={112} w={250} h={86} title="Keeper bot" note="Anyone can run it" tone="long" />
      </g>

      {link(0, "M250 140H426", [338, 140], "open basket", [338, 116], "USDC")}
      {link(0, "M150 198V258H296", [150, 228], "deposit", [216, 250], "USDC")}
      {link(1, "M560 70V108", [560, 90], "read price", [630, 95], "SOL")}
      {link(2, "M660 198V215H835V228", [748, 215], "save", [748, 195])}
      {link(3, "M870 155H694", [782, 155], "liquidate / trigger", [782, 131])}
      {link(4, "M296 290H70V202", [150, 290], "payout", [222, 282], "USDC")}
    </Svg>
  );
}

/** Open, manage, end: the life of a basket, revealed in three steps (0 to 2). */
export function LifecycleDiagram({ step }: { step: number }) {
  const show = (at: number) => ({ opacity: step >= at ? 1 : 0.16, style: { transition: "opacity 0.35s" } });
  const stages = [
    { x: 0, title: "Open", lines: ["USDC goes in,", "two legs are created"], code: ["open_basket"], symbol: "USDC" as const },
    { x: 400, title: "Manage", lines: ["Set take profit and", "stop loss, or cut a leg"], code: ["set_tp_sl", "partial_close"] },
  ];
  const ends = [
    { y: 0, title: "You close", note: "Any time", code: "close_basket", tone: "primary" as Tone },
    { y: 108, title: "Target hit", note: "Take profit or stop loss", code: "execute_trigger", tone: "long" as Tone },
    { y: 216, title: "Liquidated", note: "Balance under 5%", code: "liquidate", tone: "short" as Tone },
  ];
  return (
    <Svg height={310} label="A basket is opened, managed, then closed, triggered or liquidated">
      {stages.map((stage, i) => (
        <g key={stage.title} {...show(i)}>
          <rect x={stage.x} y={20} width={300} height={270} rx={18} fill="var(--card)" stroke={step === i ? "var(--primary)" : color.default} strokeWidth={step === i ? 2 : 1} />
          <circle cx={stage.x + 36} cy={56} r={16} fill="var(--primary)" />
          <Text x={stage.x + 36} y={62} size={16} bold fill="var(--background)">
            {i + 1}
          </Text>
          <Text x={stage.x + 64} y={64} size={24} bold anchor="start">
            {stage.title}
          </Text>
          {stage.lines.map((line, n) => (
            <Text key={line} x={stage.x + 24} y={116 + n * 28} size={18} anchor="start">
              {line}
            </Text>
          ))}
          {stage.code.map((name, n) => (
            <g key={name}>
              <rect x={stage.x + 24} y={244 - (stage.code.length - 1 - n) * 44} width={252} height={34} rx={8} fill="var(--background)" />
              <Text x={stage.x + 150} y={266 - (stage.code.length - 1 - n) * 44} size={15} mono fill="var(--primary)">
                {name}
              </Text>
            </g>
          ))}
          {stage.symbol && <Token x={stage.x + 260} y={56} symbol={stage.symbol} size={36} />}
        </g>
      ))}
      {step >= 1 && (
        <g>
          <Edge d="M300 155H396" />
          {step === 1 && <Flow path="M300 155H396" count={2} dur={1.6} />}
        </g>
      )}

      {ends.map((end) => (
        <g key={end.code} {...show(2)}>
          <rect x={810} y={end.y} width={310} height={94} rx={16} fill="var(--card)" />
          <rect x={810} y={end.y} width={310} height={94} rx={16} fill={color[end.tone]} opacity={0.1} />
          <rect x={810} y={end.y} width={310} height={94} rx={16} fill="none" stroke={color[end.tone]} strokeWidth={1.5} />
          <Text x={832} y={end.y + 36} size={20} bold anchor="start">
            {end.title}
          </Text>
          <Text x={832} y={end.y + 60} size={14} muted anchor="start">
            {end.note}
          </Text>
          <Text x={1100} y={end.y + 80} size={13} mono anchor="end" fill={color[end.tone]}>
            {end.code}
          </Text>
        </g>
      ))}
      {step >= 2 &&
        ["M700 135C760 135 750 47 806 47", "M700 155H806", "M700 175C760 175 750 263 806 263"].map((path) => (
          <g key={path}>
            <Edge d={path} />
            <Flow path={path} count={1} dur={1.8} />
          </g>
        ))}
    </Svg>
  );
}

/** Two legs lending margin to each other through one pool. */
export function PoolDemo() {
  return (
    <svg viewBox="0 0 640 130" width={580} height={118} role="img" aria-label="Margin flowing between SOL and ETH through one pool">
      <defs>
        <Round />
      </defs>
      <path d="M70 55H248M392 55H570" stroke="var(--primary)" strokeWidth={1.5} strokeDasharray="4 5" opacity={0.6} />
      <rect x={248} y={20} width={144} height={70} rx={14} fill="var(--card)" stroke="var(--primary)" strokeWidth={1.5} />
      <Token x={282} y={55} symbol="USDC" size={34} />
      <Text x={345} y={50} size={14} bold>
        Margin
      </Text>
      <Text x={345} y={68} size={14} bold>
        pool
      </Text>
      <Flow path="M70 55H248" count={3} dur={2.2} />
      <Flow path="M392 55H570" count={3} dur={2.2} />
      <Token x={44} y={55} symbol="SOL" size={52} />
      <Token x={596} y={55} symbol="ETH" size={52} />
      <Text x={44} y={108} size={13} bold fill="var(--long)">
        SOL +50%
      </Text>
      <Text x={596} y={108} size={13} bold fill="var(--short)">
        ETH −40%
      </Text>
      <Text x={320} y={120} size={13} muted>
        Profit on one leg keeps the other open
      </Text>
    </svg>
  );
}

export function RoadmapDiagram() {
  const stages = [
    { title: "Today", tone: "long" as Tone, items: ["Live on devnet", "2 legs, same direction", "Fixed 3x"] },
    { title: "Next", tone: "primary" as Tone, items: ["2x to 5x leverage", "Hedged pairs", "More legs and markets"] },
    { title: "Before mainnet", tone: "b" as Tone, items: ["Fresh Pyth update per trade", "Audit", "Real liquidity"] },
  ];
  return (
    <Svg height={290} label="Roadmap from devnet to mainnet">
      <Edge d="M40 30H1100" />
      {stages.map((stage, i) => {
        const x = i * 385;
        return (
          <g key={stage.title}>
            <circle cx={x + 175} cy={30} r={11} fill={color[stage.tone]} />
            <rect x={x} y={66} width={350} height={224} rx={18} fill="var(--card)" stroke={color[stage.tone]} strokeWidth={1.5} />
            <Text x={x + 28} y={112} size={22} bold anchor="start">
              {stage.title}
            </Text>
            {stage.items.map((item, j) => (
              <g key={item}>
                <circle cx={x + 34} cy={156 + j * 44} r={4} fill={color[stage.tone]} />
                <Text x={x + 50} y={161 + j * 44} size={16} muted anchor="start">
                  {item}
                </Text>
              </g>
            ))}
          </g>
        );
      })}
    </Svg>
  );
}
