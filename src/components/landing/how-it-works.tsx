import { Coins, Layers, SlidersHorizontal, Waypoints } from "lucide-react";
import { Section } from "./section";

const steps = [
  {
    icon: Coins,
    title: "Deposit margin",
    body: "Put USDC into a basket, for example $100. Only this money is at risk.",
  },
  {
    icon: Layers,
    title: "Pick two tokens",
    body: "Choose the pair and one direction. Every leg goes long, or every leg goes short.",
  },
  {
    icon: SlidersHorizontal,
    title: "Split the margin",
    body: "Drag the slider to give each leg its share. Every leg trades at the same 3x leverage.",
  },
  {
    icon: Waypoints,
    title: "Trade as one",
    body: "One balance, one maintenance check. Profit on one leg becomes margin for the other.",
  },
];

export function HowItWorks() {
  return (
    <Section
      id="how"
      eyebrow="How it works"
      title="Four steps, one shared balance."
      lede="The basket tracks a single number: margin plus the PnL of every leg. It is liquidated only when that number drops below the maintenance margin."
    >
      <ol className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border md:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step.title} className="flex flex-col gap-4 bg-surface p-5">
            <div className="flex items-center justify-between">
              <span className="grid size-9 place-items-center rounded-xl bg-primary/12 text-primary">
                <step.icon className="size-4" />
              </span>
              <span className="font-mono text-[11px] text-faint">0{index + 1}</span>
            </div>
            <div>
              <h3 className="text-[15px] font-semibold tracking-[-0.01em]">{step.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-border bg-surface p-5 font-mono text-[12px] leading-6 text-muted-foreground">
        <p>
          <span className="text-foreground">equity</span> = margin + PnL(AVAX) + PnL(LINK)
        </p>
        <p>
          <span className="text-foreground">maintenance</span> = 5% x total position size
        </p>
        <p>
          <span className="text-foreground">liquidate</span> only if equity {"<"} maintenance
        </p>
      </div>
    </Section>
  );
}
