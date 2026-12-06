import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Section({
  id,
  title,
  lede,
  children,
  className,
}: {
  id?: string;
  title: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("scroll-mt-24 px-5 py-16 md:py-24", className)}>
      <div className="mx-auto max-w-[1240px]">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-[34px] font-semibold leading-[1.08] tracking-[-0.04em] text-balance md:text-[46px]">
            {title}
          </h2>
          {lede && (
            <p className="mx-auto mt-4 max-w-[58ch] text-[16px] leading-relaxed text-muted-foreground text-pretty md:text-[17px]">
              {lede}
            </p>
          )}
        </div>
        <div className="mt-12 md:mt-16">{children}</div>
      </div>
    </section>
  );
}

export function Tag({ children, tone = "primary", className }: { children: ReactNode; tone?: "primary" | "long" | "short" | "muted"; className?: string }) {
  const square = {
    primary: "bg-primary",
    long: "bg-long",
    short: "bg-short",
    muted: "bg-faint",
  }[tone];
  return (
    <span
      className={cn(
        "glass-flat inline-flex h-7 w-fit items-center gap-2 rounded-full px-3 font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-muted-foreground",
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-[1px]", square)} />
      {children}
    </span>
  );
}

const external = (href: string) => href.startsWith("http");

export function PillLink({
  href,
  children,
  variant = "solid",
  className,
  ...props
}: Omit<ComponentProps<typeof Link>, "href"> & { href: string; variant?: "solid" | "outline"; children: ReactNode }) {
  const classes = cn(
    "press inline-flex h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 text-[15px] font-semibold tracking-[-0.01em] outline-none transition-[background-color,box-shadow,opacity] focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    variant === "solid"
      ? "bg-foreground text-background hover:opacity-90"
      : "glass-flat text-foreground hover:bg-surface-hover/60",
    className,
  );
  if (external(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" className={classes}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes} {...props}>
      {children}
    </Link>
  );
}

export function ArrowCircle({
  href,
  label,
  size = "lg",
  variant = "glass",
  className,
}: {
  href: string;
  label: string;
  size?: "md" | "lg";
  variant?: "glass" | "solid";
  className?: string;
}) {
  const classes = cn(
    "press group/arrow grid shrink-0 place-items-center rounded-full outline-none transition-[background-color,opacity] focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    size === "lg" ? "size-12" : "size-10",
    variant === "solid" ? "bg-foreground text-background hover:opacity-90" : "glass-flat text-foreground hover:bg-surface-hover/60",
    className,
  );
  const icon = (
    <ArrowRight
      className={cn("transition-transform duration-300 ease-out group-hover/arrow:translate-x-0.5", size === "lg" ? "size-[18px]" : "size-4")}
    />
  );
  if (external(href)) {
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label={label} className={classes}>
        {icon}
      </a>
    );
  }
  return (
    <Link href={href} aria-label={label} className={classes}>
      {icon}
    </Link>
  );
}

export function SoftCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <article
      className={cn(
        "relative overflow-hidden rounded-[22px] border border-border/80 bg-card shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.04)]",
        className,
      )}
    >
      {children}
    </article>
  );
}
