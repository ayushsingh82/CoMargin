import {
  Activity,
  Bot,
  Eye,
  Gauge,
  Scissors,
  Target,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Section } from "./section";

const features = [
  {
    icon: Activity,
    title: "Live liquidation prices",
    body: "Each leg’s liquidation price is recomputed on every tick, so you watch it move away as the other leg gains.",
    wide: true,
  },
  {
    icon: Target,
    title: "TP/SL, two ways",
    body: "Set exits on a leg’s price, or on the basket’s combined PnL.",
  },
  {
    icon: Scissors,
    title: "Partial close",
    body: "Trim one leg. Realized PnL stays in the basket as margin.",
  },
  {
    icon: Bot,
    title: "Keeper driven",
    body: "A keeper watches every basket and triggers liquidations and TP/SL.",
  },
  {
    icon: Gauge,
    title: "Pyth prices",
    body: "Oracle updates fast enough for per-leg liquidation prices that keep up with the market.",
  },
  {
    icon: Eye,
    title: "Inspectable on-chain",
    body: "A basket is a Solana account anyone can read, so its margin state is never hidden.",
    wide: true,
  },
];

export function Features() {
  return (
    <Section
      id="features"
      eyebrow="Built for the trade"
      title="Everything a two-leg trade needs."
      lede="Fast, cheap Solana transactions make keeper-driven exits and basket-level liquidations practical."
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {features.map((feature) => (
          <article
            key={feature.title}
            className={cn(
              "group relative overflow-hidden rounded-2xl border border-border bg-surface p-5 transition-colors hover:border-border-strong",
              feature.wide && "lg:col-span-2",
            )}
          >
            <feature.icon className="size-5 text-primary" />
            <h3 className="mt-5 text-[15px] font-semibold tracking-[-0.01em]">{feature.title}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{feature.body}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}
