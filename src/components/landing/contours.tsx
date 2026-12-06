import { cn } from "@/lib/utils";

type Hill = { x: number; y: number; r: number; rings: number; seed: number; squash?: number };

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothClosed(points: [number, number][]) {
  const n = points.length;
  const at = (index: number) => points[(index + n) % n];
  let path = `M${at(0)[0].toFixed(1)} ${at(0)[1].toFixed(1)}`;
  for (let index = 0; index < n; index++) {
    const [x0, y0] = at(index - 1);
    const [x1, y1] = at(index);
    const [x2, y2] = at(index + 1);
    const [x3, y3] = at(index + 2);
    const c1 = [x1 + (x2 - x0) / 6, y1 + (y2 - y0) / 6];
    const c2 = [x2 - (x3 - x1) / 6, y2 - (y3 - y1) / 6];
    path += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return `${path}Z`;
}

function hillPaths({ x, y, r, rings, seed, squash = 0.72 }: Hill) {
  const next = random(seed);
  const waves = [2, 3, 5, 7].map((frequency, index) => ({
    frequency,
    amplitude: (0.16 / (index + 1)) * (0.6 + next()),
    phase: next() * Math.PI * 2,
    drift: (next() - 0.5) * 0.5,
  }));
  const paths: { d: string; major: boolean }[] = [];
  for (let ring = 1; ring <= rings; ring++) {
    const radius = (r * ring) / rings;
    const points: [number, number][] = [];
    const steps = 48;
    for (let step = 0; step < steps; step++) {
      const theta = (step / steps) * Math.PI * 2;
      let factor = 1;
      for (const wave of waves) {
        factor += wave.amplitude * Math.sin(wave.frequency * theta + wave.phase + wave.drift * ring);
      }
      points.push([x + Math.cos(theta) * radius * factor, y + Math.sin(theta) * radius * factor * squash]);
    }
    paths.push({ d: smoothClosed(points), major: ring % 4 === 0 });
  }
  return paths;
}

const HERO_HILLS: Hill[] = [
  { x: 120, y: 520, r: 330, rings: 22, seed: 11 },
  { x: 1330, y: 430, r: 360, rings: 24, seed: 23 },
  { x: 430, y: 980, r: 300, rings: 18, seed: 37 },
  { x: 1060, y: 1000, r: 320, rings: 20, seed: 41 },
  { x: 760, y: 80, r: 220, rings: 12, seed: 53, squash: 0.55 },
  { x: 1180, y: 60, r: 160, rings: 9, seed: 61 },
  { x: 250, y: 90, r: 170, rings: 9, seed: 71 },
];

const FOOTER_HILLS: Hill[] = [
  { x: 1180, y: 620, r: 420, rings: 26, seed: 83 },
  { x: 220, y: 700, r: 330, rings: 20, seed: 97 },
  { x: 720, y: 820, r: 260, rings: 14, seed: 101 },
];

const CARD_HILLS: Hill[] = [
  { x: 180, y: 260, r: 260, rings: 16, seed: 109 },
  { x: 640, y: 120, r: 240, rings: 14, seed: 113 },
];

const sets = {
  hero: { hills: HERO_HILLS.flatMap(hillPaths), box: "0 0 1440 1000" },
  footer: { hills: FOOTER_HILLS.flatMap(hillPaths), box: "0 0 1440 900" },
  card: { hills: CARD_HILLS.flatMap(hillPaths), box: "0 0 800 400" },
};

export function Contours({ variant = "hero", className }: { variant?: keyof typeof sets; className?: string }) {
  const { hills, box } = sets[variant];
  return (
    <svg
      aria-hidden
      viewBox={box}
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    >
      <g fill="none" strokeLinejoin="round">
        {hills.map((path, index) => (
          <path
            key={index}
            d={path.d}
            stroke={path.major ? "var(--contour-strong)" : "var(--contour)"}
            strokeWidth={path.major ? 1.25 : 1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </g>
    </svg>
  );
}
