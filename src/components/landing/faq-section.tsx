"use client";

import { LogoMark } from "@/components/brand/logo";
import { Faq, type FaqItem } from "@/components/rareui/faq";

const items: FaqItem[] = [
  {
    id: "what",
    question: "What is basket margin?",
    answer:
      "A margin mode between isolated and cross. Positions in a basket share one balance and one maintenance check. Nothing outside the basket can be touched.",
  },
  {
    id: "liquidation",
    question: "When does a basket get liquidated?",
    answer:
      "Only when its combined equity, margin plus every leg’s PnL, falls below maintenance margin: 5% of the total position size.",
  },
  {
    id: "moving",
    question: "Why do the liquidation prices keep moving?",
    answer:
      "Each leg’s liquidation price assumes the other legs stay where they are. When SOL gains, its profit becomes extra margin, so ETH’s liquidation price moves further away.",
  },
  {
    id: "tradeoff",
    question: "Is there a downside?",
    answer:
      "Yes. The legs share one fate: if one crashes far enough, the whole basket is liquidated, where isolated margin would have kept the other leg.",
  },
  {
    id: "leverage",
    question: "What leverage and directions can I use?",
    answer:
      "3x on every leg, all long or all short, during the hackathon demo. Adjustable leverage and long/short pairs are next on the roadmap.",
  },
  {
    id: "prices",
    question: "Where do prices come from?",
    answer:
      "Pyth price feeds. The terminal always shows which feed is live, and labels a fallback feed when one is in use.",
  },
];

export function FaqSection() {
  return (
    <Faq
      items={items}
      defaultValue="what"
      avatar={<LogoMark className="size-5" />}
      className="mx-auto max-w-2xl"
    />
  );
}
