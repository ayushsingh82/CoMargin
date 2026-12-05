import { ScenarioCompare, type ScenarioPreset } from "@/components/shared/scenario-compare";
import { LEVERAGE, MMR } from "@/lib/basketMath";
import { Section } from "./section";

const legs = [
  { symbol: "AVAX", entry: 20, margin: 50 },
  { symbol: "LINK", entry: 10, margin: 50 },
].map((leg) => ({ ...leg, size: (leg.margin * LEVERAGE) / leg.entry }));

const presets: ScenarioPreset[] = [
  { label: "LINK -40%", moves: [0, -0.4] },
  { label: "AVAX +40%, LINK -70%", moves: [0.4, -0.7] },
  { label: "LINK -65%", moves: [0, -0.65] },
  { label: "Both -30%", moves: [-0.3, -0.3] },
];

export function CompareSection() {
  return (
    <Section
      id="compare"
      eyebrow="Try it"
      title="Same trade, two margin modes."
      lede={`$100 of margin, split $50 and $50, long AVAX and LINK at ${LEVERAGE}x. Maintenance margin is ${MMR * 100}% of position size. Drag the prices and watch where each mode gives up.`}
    >
      <ScenarioCompare side="long" legs={legs} presets={presets} initialMoves={[0, -0.4]} />
    </Section>
  );
}
