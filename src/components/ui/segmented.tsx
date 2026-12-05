"use client";

import { motion, useReducedMotion } from "motion/react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = {
  value: T;
  label: ReactNode;
  tone?: "long" | "short" | "primary";
  disabled?: boolean;
};

const toneClass = {
  long: "bg-long text-long-foreground",
  short: "bg-short text-short-foreground",
  primary: "bg-primary text-primary-foreground",
  neutral: "bg-raised text-foreground shadow-[0_0_0_1px_var(--border),0_1px_2px_rgba(0,0,0,0.08)]",
} as const;

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  label,
  className,
  stretch,
}: {
  value: T;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  size?: "sm" | "md";
  label: string;
  className?: string;
  stretch?: boolean;
}) {
  const id = useId();
  const reduced = useReducedMotion();

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "relative inline-flex rounded-lg bg-surface-2 p-0.5 shadow-[inset_0_0_0_1px_var(--border)]",
        stretch && "flex w-full",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative z-0 inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40",
              size === "sm" ? "h-6 px-2 text-[11px]" : "h-8 px-3 text-[13px]",
              stretch && "flex-1",
              active
                ? option.tone === "long"
                  ? "text-long-foreground"
                  : option.tone === "short"
                    ? "text-short-foreground"
                    : option.tone === "primary"
                      ? "text-primary-foreground"
                      : "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={`${id}-indicator`}
                transition={reduced ? { duration: 0 } : { type: "spring", bounce: 0.16, duration: 0.38 }}
                className={cn("absolute inset-0 -z-10 rounded-md", toneClass[option.tone ?? "neutral"])}
              />
            )}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
