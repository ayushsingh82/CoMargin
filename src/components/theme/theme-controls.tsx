"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { ThemeSelector } from "@/components/rareui/theme-selector";
import { cn } from "@/lib/utils";
import { setTheme, useTheme, type Theme } from "./theme";

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme } = useTheme();

  return (
    <button
      type="button"
      aria-label="Toggle color theme"
      onClick={(event) => {
        const next = document.documentElement.classList.contains("dark") ? "light" : "dark";
        setTheme(next, { x: event.clientX, y: event.clientY });
      }}
      className={cn(
        "press relative grid size-8 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none hover:bg-surface-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
        className,
      )}
      data-theme={resolvedTheme ?? undefined}
    >
      <Sun className="size-4 rotate-0 scale-100 transition-transform duration-300 dark:-rotate-90 dark:scale-0" />
      <Moon className="absolute size-4 rotate-90 scale-0 transition-transform duration-300 dark:rotate-0 dark:scale-100" />
    </button>
  );
}

export function ThemePicker({ className }: { className?: string }) {
  const { theme } = useTheme();
  return (
    <ThemeSelector
      className={className}
      value={theme}
      onChange={(value, origin) => setTheme(value as Theme, origin)}
    />
  );
}

export function ThemeLabel() {
  const { theme } = useTheme();
  const Icon = theme === "light" ? Sun : theme === "system" ? Monitor : Moon;
  return (
    <span className="inline-flex items-center gap-1.5 capitalize">
      <Icon className="size-3.5" />
      {theme ?? "dark"}
    </span>
  );
}
