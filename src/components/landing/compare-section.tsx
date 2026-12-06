import { ScenarioCompare, type ScenarioPreset } from "@/components/shared/scenario-compare";
import { LEVERAGE, MMR } from "@/lib/basketMath";
import { Section } from "./section";

const legs = [
  { symbol: "SOL", entry: 100, margin: 50 },
  { symbol: "ETH", entry: 2000, margin: 50 },
].map((leg) => ({ ...leg, size: (leg.margin * LEVERAGE) / leg.entry }));

const presets: ScenarioPreset[] = [
  { label: "ETH -40%", moves: [0, -0.4] },
  { label: "SOL +40%, ETH -70%", moves: [0.4, -0.7] },
  { label: "ETH -65%", moves: [0, -0.65] },
  { label: "Both -30%", moves: [-0.3, -0.3] },
];

export function CompareSection() {
  return (
    <Section
      id="compare"
      title="Same trade, two margin modes"
      lede={`$100 of margin, split $50 and $50, long SOL and ETH at ${LEVERAGE}x. Maintenance margin is ${MMR * 100}% of position size. Drag the prices and watch where each mode gives up.`}
    >
      <div className="relative">
        <div
          aria-hidden
          className="absolute -inset-y-6 inset-x-0 -z-10 rounded-[48px] md:-inset-x-10 bg-[radial-gradient(50%_60%_at_20%_40%,color-mix(in_oklab,var(--leg-a)_16%,transparent),transparent),radial-gradient(50%_60%_at_80%_60%,color-mix(in_oklab,var(--leg-b)_14%,transparent),transparent)] blur-2xl"
        />
        <div className="glass rounded-[28px] p-2 md:p-3">
          <ScenarioCompare side="long" legs={legs} presets={presets} initialMoves={[0, -0.4]} />
        </div>
      </div>
    </Section>
  );
}
