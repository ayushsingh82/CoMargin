import { site } from "@/lib/site";
import { ArrowCircle, Section, Tag } from "./section";

const parts = [
  {
    name: "Anchor program",
    role: "On-chain",
    tone: "primary" as const,
    body: "Opens, partly closes and closes baskets, stores TP/SL triggers and reads Pyth price accounts directly. Liquidation is an instruction anyone can call.",
    path: "anchor/programs/basket",
    href: `${site.repo}/tree/main/anchor/programs/basket/src`,
  },
  {
    name: "Keeper bot",
    role: "Off-chain",
    tone: "long" as const,
    body: "Loops over every open basket and calls the permissionless liquidate and trigger instructions. The program re-checks everything.",
    path: "anchor/keeper/keeper.ts",
    href: `${site.repo}/blob/main/anchor/keeper/keeper.ts`,
  },
  {
    name: "Trading terminal",
    role: "Frontend",
    tone: "muted" as const,
    body: "Pick a pair, split the margin, sign with your wallet, then set TP/SL per leg or for the whole basket.",
    path: "src/app/app",
    href: `${site.repo}/tree/main/src/app/app`,
  },
  {
    name: "Shared math",
    role: "Parity",
    tone: "short" as const,
    body: "The same fixed-point margin math in TypeScript and Rust, with a parity check that prints matching lines from both.",
    path: "src/lib/basket/basketMath.ts",
    href: `${site.repo}/blob/main/src/lib/basket/basketMath.ts`,
  },
];

export function Inside() {
  return (
    <Section
      id="inside"
      title="Built in the open"
      lede="Four pieces, one repository. Every number the terminal shows comes from the same math the program enforces."
    >
      <ol className="mx-auto max-w-[1040px] border-t border-border">
        {parts.map((part, index) => (
          <li
            key={part.name}
            className="group grid grid-cols-[auto_1fr_auto] items-start gap-x-5 gap-y-3 border-b border-border py-7 md:grid-cols-[72px_1.1fr_1.6fr_auto] md:items-center md:gap-x-8"
          >
            <span className="font-mono text-[13px] text-faint transition-colors group-hover:text-primary md:text-[15px]">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="flex flex-col items-start gap-2.5">
              <h3 className="text-[22px] font-semibold tracking-[-0.03em] md:text-[26px]">{part.name}</h3>
              <Tag tone={part.tone}>{part.role}</Tag>
            </div>
            <div className="col-span-3 col-start-1 row-start-2 md:col-span-1 md:col-start-auto md:row-start-auto">
              <p className="text-[14.5px] leading-relaxed text-muted-foreground">{part.body}</p>
              <p className="mt-2 font-mono text-[12px] text-faint">{part.path}</p>
            </div>
            <ArrowCircle href={part.href} label={`${part.name} on GitHub`} size="md" className="col-start-3 row-start-1 md:col-start-auto md:row-start-auto" />
          </li>
        ))}
      </ol>
    </Section>
  );
}
