import { ArrowUp, CodeXml } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { LiquidGlass } from "@/components/ui/liquid-glass";
import { PairIcon } from "@/components/ui/token-icon";
import { LEVERAGE } from "@/lib/basketMath";
import { site } from "@/lib/site";
import { Contours } from "./contours";
import { ArrowCircle, SoftCard } from "./section";

function CtaCard({
  title,
  body,
  href,
  cta,
  glow,
  chip,
}: {
  title: string;
  body: string;
  href: string;
  cta: string;
  glow: string;
  chip: ReactNode;
}) {
  return (
    <SoftCard className="flex flex-col p-3">
      <div className="relative isolate grid h-[240px] place-items-center overflow-hidden rounded-[16px] border border-border/70 bg-background/60 md:h-[280px]">
        <Contours variant="card" className="-z-10" />
        <div aria-hidden className="absolute inset-0 -z-10" style={{ background: glow }} />
        <LiquidGlass radius={999} bevelDepth={10} scale={30} aberration={2} contentClassName="flex h-14 items-center gap-3 pl-3 pr-5">
          {chip}
        </LiquidGlass>
      </div>
      <div className="flex items-end justify-between gap-6 px-4 pb-4 pt-6">
        <div>
          <h3 className="text-[24px] font-semibold tracking-[-0.03em]">{title}</h3>
          <p className="mt-2 max-w-[42ch] text-[14.5px] leading-relaxed text-muted-foreground">{body}</p>
        </div>
        <ArrowCircle href={href} label={cta} variant="solid" />
      </div>
    </SoftCard>
  );
}

export function CtaBand() {
  return (
    <section className="px-5 py-20 md:py-28">
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-[40px] font-semibold leading-[1.04] tracking-[-0.045em] text-balance md:text-[60px]">
            Ready to trade?
          </h2>
          <p className="mx-auto mt-4 max-w-[48ch] text-[16px] leading-relaxed text-muted-foreground md:text-[17px]">
            Everything runs on Solana devnet with test USDC, so you can break things for free.
          </p>
        </div>
        <div className="mt-12 grid gap-4 md:mt-16 md:grid-cols-2">
          <CtaCard
            title="Trade a basket"
            body="Connect a devnet wallet, claim 1,000 test USDC in the terminal and open your first two-leg basket."
            href="/app"
            cta="Launch app"
            glow="radial-gradient(45% 60% at 30% 40%, color-mix(in oklab, var(--leg-a) 30%, transparent), transparent), radial-gradient(45% 60% at 72% 62%, color-mix(in oklab, var(--primary) 32%, transparent), transparent)"
            chip={
              <>
                <PairIcon symbols={["SOL", "ETH"]} size={30} />
                <span className="text-[15px] font-semibold tracking-[-0.02em]">SOL + ETH</span>
                <span className="rounded-full bg-long/12 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-long">
                  {LEVERAGE}x long
                </span>
              </>
            }
          />
          <CtaCard
            title="Read the code"
            body="The Anchor program, the keeper and this site are open source. Start with the shared margin math."
            href={site.repo}
            cta="Source code on GitHub"
            glow="radial-gradient(45% 60% at 70% 38%, color-mix(in oklab, var(--leg-b) 30%, transparent), transparent), radial-gradient(45% 60% at 28% 64%, color-mix(in oklab, var(--primary) 30%, transparent), transparent)"
            chip={
              <>
                <span className="grid size-8 place-items-center rounded-full bg-foreground text-background">
                  <CodeXml className="size-4" />
                </span>
                <span className="font-mono text-[13px] font-medium">anchor/programs/basket</span>
              </>
            }
          />
        </div>
      </div>
    </section>
  );
}

const columns = [
  {
    title: "Product",
    links: [
      { label: "Trading terminal", href: "/app" },
      { label: "How it works", href: "#how" },
      { label: "Compare margin modes", href: "#compare" },
      { label: "FAQ", href: "#faq" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Source code", href: site.repo },
      { label: "Solana explorer", href: `${site.explorer}?cluster=${site.cluster}` },
      { label: "Pyth Network", href: site.pyth },
    ],
  },
  {
    title: "Credits",
    links: [
      { label: "Rare UI", href: site.rareui },
      { label: "Aceternity UI", href: site.aceternity },
      { label: "TradingView Lightweight Charts", href: site.lightweightCharts },
    ],
  },
];

const linkClass = "text-[14px] text-muted-foreground transition-colors hover:text-foreground";

function FootLink({ href, children }: { href: string; children: ReactNode }) {
  if (href.startsWith("http")) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={linkClass}>
        {children}
      </a>
    );
  }
  if (href.startsWith("#")) {
    return (
      <a href={href} className={linkClass}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={linkClass}>
      {children}
    </Link>
  );
}

export function Footer() {
  return (
    <footer className="px-3 pb-3 md:px-5 md:pb-5">
      <div className="relative isolate overflow-hidden rounded-[28px] border border-border bg-card px-6 pt-14 md:rounded-[36px] md:px-12 md:pt-16">
        <Contours variant="footer" className="-z-10 [mask-image:linear-gradient(to_bottom,transparent_10%,#000_70%)]" />
        <div
          aria-hidden
          className="absolute -bottom-40 left-1/2 -z-10 h-[420px] w-[900px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)] blur-2xl"
        />
        <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm text-[14px] leading-relaxed text-muted-foreground">{site.description}</p>
          </div>
          {columns.map((column) => (
            <div key={column.title}>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-faint">{column.title}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <FootLink href={link.href}>{link.label}</FootLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-16 flex items-end justify-between gap-6 md:mt-24">
          <p
            aria-hidden
            className="select-none bg-gradient-to-b from-foreground/25 to-foreground/5 pb-[0.16em] bg-clip-text text-[clamp(56px,15.5vw,230px)] font-semibold leading-none tracking-[-0.07em] text-transparent"
          >
            comargin
          </p>
          <a href="#top" aria-label="Back to top" className="group mb-8 shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/60 md:mb-12">
            <LiquidGlass radius={999} bevelDepth={10} scale={26} aberration={2} className="size-14" contentClassName="grid size-full place-items-center">
              <ArrowUp className="size-5 transition-transform duration-300 group-hover:-translate-y-0.5" />
            </LiquidGlass>
          </a>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-5 text-[12.5px] text-faint md:px-6">
        <p>Built for the Solana Perps and Prediction Markets hackathon. Devnet only, not financial advice.</p>
        <p>Prices from Pyth Network, with a public fallback feed.</p>
      </div>
    </footer>
  );
}
