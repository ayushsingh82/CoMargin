import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Section({
  id,
  eyebrow,
  title,
  lede,
  children,
  className,
}: {
  id?: string;
  eyebrow: string;
  title: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={cn("scroll-mt-20 px-5 py-20 md:py-28", className)}>
      <div className="mx-auto max-w-6xl">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-primary">
            {eyebrow}
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-[1.1] tracking-[-0.035em] text-balance md:text-[40px]">
            {title}
          </h2>
          {lede && (
            <p className="mt-4 text-[16px] leading-relaxed text-muted-foreground text-pretty">{lede}</p>
          )}
        </div>
        <div className="mt-12">{children}</div>
      </div>
    </section>
  );
}
