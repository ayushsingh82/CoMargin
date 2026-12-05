"use client";

import { useSyncExternalStore } from "react";
import { DARK_QUERY, DEFAULT_THEME, THEME_KEY } from "./theme-script";

export type Theme = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const listeners = new Set<() => void>();

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

function readTheme(): Theme {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    return isTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function resolve(theme: Theme): ResolvedTheme {
  if (theme !== "system") return theme;
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function readResolved(): ResolvedTheme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function apply(theme: Theme) {
  const root = document.documentElement;
  const resolved = resolve(theme);
  root.classList.toggle("dark", resolved === "dark");
  root.style.colorScheme = resolved;
}

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia(DARK_QUERY);
  const onMedia = () => {
    if (readTheme() === "system") {
      apply("system");
      notify();
    }
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY) {
      apply(readTheme());
      notify();
    }
  };
  media.addEventListener("change", onMedia);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onMedia);
    window.removeEventListener("storage", onStorage);
  };
}

type Origin = { x: number; y: number };

export function setTheme(theme: Theme, origin?: Origin) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {}

  const commit = () => {
    apply(theme);
    notify();
  };

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const changes = resolve(theme) !== readResolved();
  if (!origin || reduced || !changes || typeof document.startViewTransition !== "function") {
    commit();
    return;
  }

  const radius = Math.hypot(
    Math.max(origin.x, window.innerWidth - origin.x),
    Math.max(origin.y, window.innerHeight - origin.y),
  );
  const transition = document.startViewTransition(commit);
  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${origin.x}px ${origin.y}px)`,
            `circle(${radius}px at ${origin.x}px ${origin.y}px)`,
          ],
        },
        {
          duration: 520,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
          pseudoElement: "::view-transition-new(root)",
        },
      );
    })
    .catch(() => {});
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => null);
  const resolvedTheme = useSyncExternalStore(subscribe, readResolved, () => null);
  return { theme, resolvedTheme, setTheme };
}
