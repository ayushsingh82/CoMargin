import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-controls";
import { ButtonLink } from "@/components/ui/button";

const links = [
  { href: "#modes", label: "Margin modes" },
  { href: "#compare", label: "Compare" },
  { href: "#how", label: "How it works" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/75 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-4 px-5">
        <Link href="/" aria-label="Basket home" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <Logo />
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-lg px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <ThemeToggle />
          <ButtonLink href="/app" size="sm" className="pr-2.5">
            Launch app
            <ArrowRight className="size-3.5" />
          </ButtonLink>
        </div>
      </div>
    </header>
  );
}
