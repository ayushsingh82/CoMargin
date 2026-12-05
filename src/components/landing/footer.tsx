import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { site } from "@/lib/site";

export function CtaBand() {
  return (
    <section className="px-5 pb-20">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl border border-border bg-surface px-6 py-14 text-center md:py-20">
        <div aria-hidden className="grid-fade absolute inset-0 opacity-60" />
        <div
          aria-hidden
          className="absolute left-1/2 top-full h-[420px] w-[820px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)]"
        />
        <div className="relative">
          <h2 className="mx-auto max-w-[18ch] text-3xl font-semibold leading-[1.1] tracking-[-0.035em] text-balance md:text-[44px]">
            Put two trades in one basket.
          </h2>
          <p className="mx-auto mt-4 max-w-[46ch] text-[15px] leading-relaxed text-muted-foreground">
            Open the terminal, pick a pair and watch each leg’s liquidation price move in real time.
          </p>
          <div className="mt-8 flex justify-center">
            <ButtonLink href="/app" size="lg" className="pr-4">
              Launch app
              <ArrowRight className="size-4" />
            </ButtonLink>
          </div>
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
      { label: "Compare margin modes", href: "#compare" },
      { label: "How it works", href: "#how" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Source code", href: site.repo },
      { label: "Pyth Network", href: site.pyth },
      { label: "Solana explorer", href: `${site.explorer}?cluster=${site.cluster}` },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-border px-5 py-12">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
            {site.description}
          </p>
          <p className="mt-4 text-[12px] text-faint">
            Built for the Solana Perps and Prediction Markets hackathon. Devnet only, not financial advice.
          </p>
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <p className="text-[12px] font-medium text-foreground">{column.title}</p>
            <ul className="mt-3 flex flex-col gap-2">
              {column.links.map((link) => (
                <li key={link.label}>
                  {link.href.startsWith("http") ? (
                    <a href={link.href} target="_blank" rel="noreferrer" className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                      {link.label}
                    </a>
                  ) : link.href.startsWith("#") ? (
                    <a href={link.href} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                      {link.label}
                    </a>
                  ) : (
                    <Link href={link.href} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mx-auto mt-10 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-border pt-6 text-[12px] text-faint">
        <p>
          UI components from{" "}
          <a href={site.rareui} target="_blank" rel="noreferrer" className="text-muted-foreground underline decoration-border-strong underline-offset-4 hover:text-foreground">
            Rare UI
          </a>
          . Charts by{" "}
          <a href={site.lightweightCharts} target="_blank" rel="noreferrer" className="text-muted-foreground underline decoration-border-strong underline-offset-4 hover:text-foreground">
            TradingView Lightweight Charts
          </a>
          .
        </p>
        <p>Prices from Pyth Network, with a public fallback feed.</p>
      </div>
    </footer>
  );
}
