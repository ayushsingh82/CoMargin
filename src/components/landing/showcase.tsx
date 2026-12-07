import { ChevronLeft, ChevronRight, Lock, RotateCw } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ArrowCircle, PillLink, Section } from "./section";

export function Showcase() {
  return (
    <Section
      id="terminal"
      title="A basket terminal, in your browser"
      lede="Pick two tokens, split the margin and watch each leg's liquidation price move with the other leg's price."
      className="pt-10 md:pt-16"
    >
      <div className="relative">
        <div
          aria-hidden
          className="absolute inset-x-[8%] -top-10 bottom-10 -z-10 rounded-full bg-[radial-gradient(closest-side,var(--glow),transparent)] blur-3xl"
        />
        <Link
          href="/app"
          aria-label="Open the trading terminal"
          className="group block overflow-hidden rounded-[22px] border border-border-strong/70 bg-surface shadow-[0_40px_120px_-40px_rgb(0_0_0/0.45)] outline-none transition-transform duration-500 ease-out hover:-translate-y-1 focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <div className="glass-flat relative z-10 flex h-11 items-center gap-3 rounded-none px-4">
            <span className="flex gap-1.5">
              <span className="size-3 rounded-full bg-[#ff5f57]" />
              <span className="size-3 rounded-full bg-[#febc2e]" />
              <span className="size-3 rounded-full bg-[#28c840]" />
            </span>
            <span className="hidden items-center gap-1 text-faint sm:flex">
              <ChevronLeft className="size-4" />
              <ChevronRight className="size-4" />
            </span>
            <span className="mx-auto flex h-7 w-full max-w-md items-center justify-center gap-1.5 rounded-lg bg-background/60 px-3 font-mono text-[11.5px] text-muted-foreground">
              <Lock className="size-3" />
              comargin / app
              <span className="text-faint">· Solana devnet</span>
            </span>
            <RotateCw className="hidden size-3.5 text-faint sm:block" />
          </div>
          <div className="relative aspect-[1440/900] w-full overflow-hidden border-t border-border/70">
            <Image
              src="/landing/terminal-light.webp"
              alt="The CoMargin trading terminal with a SOL and ETH basket open"
              fill
              sizes="(min-width: 1280px) 1240px, 100vw"
              className="object-cover object-top dark:hidden"
              priority={false}
            />
            <Image
              src="/landing/terminal-dark.webp"
              alt="The CoMargin trading terminal with a SOL and ETH basket open"
              fill
              sizes="(min-width: 1280px) 1240px, 100vw"
              className="hidden object-cover object-top dark:block"
            />
          </div>
        </Link>
      </div>
      <div className="mt-10 flex justify-center">
        <div className="flex items-center gap-1">
          <PillLink href="/app">Open the terminal</PillLink>
          <ArrowCircle href="/app" label="Open the terminal" variant="solid" />
        </div>
      </div>
    </Section>
  );
}
