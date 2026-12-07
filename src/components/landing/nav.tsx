import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-controls";
import { LiquidGlass } from "@/components/ui/liquid-glass";

const links = [
  { href: "#terminal", label: "Terminal" },
  { href: "#how", label: "How it works" },
  { href: "#modes", label: "Margin modes" },
  { href: "#compare", label: "Compare" },
  { href: "#faq", label: "FAQ" },
];

export function LandingNav() {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
      <LiquidGlass
        radius={999}
        bevelDepth={12}
        scale={36}
        aberration={3}
        frost={3.5}
        tint="var(--glass-bar)"
        className="pointer-events-auto w-full max-w-[900px]"
        contentClassName="flex h-14 items-center justify-between gap-3 pl-5 pr-2"
      >
        <Link
          href="/"
          aria-label="CoMargin home"
          className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <Logo size="lg" />
        </Link>
        <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="rounded-full px-3 py-1.5 text-[14px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
            >
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <ThemeToggle className="rounded-full" />
          <Link
            href="/app"
            className="press inline-flex h-10 items-center rounded-full bg-foreground px-4 text-[14px] font-semibold text-background outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Launch app
          </Link>
        </div>
      </LiquidGlass>
    </header>
  );
}
