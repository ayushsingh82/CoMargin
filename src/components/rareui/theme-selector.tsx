"use client";

import {
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { cn } from "@/lib/utils";

export type ThemePalette = {
  sidebar: string;
  panel: string;
  border: string;
  strong: string;
  muted: string;
  tile: string;
};

export type ThemeOption = {
  value: string;
  label: string;
  colors: ThemePalette;
  split?: ThemePalette;
};

const DARK: ThemePalette = {
  sidebar: "#111113",
  panel: "#09090b",
  border: "rgba(255, 255, 255, 0.06)",
  strong: "#3a3a43",
  muted: "#232328",
  tile: "#18181c",
};

const LIGHT: ThemePalette = {
  sidebar: "#fbfbf9",
  panel: "#ffffff",
  border: "rgba(0, 0, 0, 0.07)",
  strong: "#d3d0c8",
  muted: "#ebe9e3",
  tile: "#f4f3ef",
};

export const DEFAULT_THEMES: ThemeOption[] = [
  { value: "light", label: "Light", colors: LIGHT },
  { value: "dark", label: "Dark", colors: DARK },
  { value: "system", label: "System", colors: LIGHT, split: DARK },
];

const bar = "block h-[2.2cqw] rounded-full";

function Preview({ colors }: { colors: ThemePalette }) {
  const vars = {
    "--ts-sidebar": colors.sidebar,
    "--ts-panel": colors.panel,
    "--ts-border": colors.border,
    "--ts-strong": colors.strong,
    "--ts-muted": colors.muted,
    "--ts-tile": colors.tile,
  } as CSSProperties;

  return (
    <span
      aria-hidden
      data-slot="theme-selector-preview"
      style={vars}
      className="absolute -bottom-[10cqw] -right-[10cqw] left-[13cqw] top-[13cqw] flex rounded-tl-[5cqw] bg-(--ts-sidebar) shadow-[0_0_0_1px_var(--ts-border),0_1px_2px_rgba(0,0,0,0.06)]"
    >
      <span className="flex w-[25cqw] shrink-0 flex-col px-[3cqw] pb-[14cqw] pt-[4cqw]">
        <span className="flex gap-[1.3cqw] px-[1.2cqw]">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="size-[2cqw] rounded-full bg-(--ts-muted)"
            />
          ))}
        </span>
        <span className="mt-[4cqw] flex flex-col gap-[1cqw]">
          <span className="flex h-[4.6cqw] items-center rounded-[1.6cqw] bg-(--ts-muted) px-[1.2cqw]">
            <span className={cn(bar, "w-[10cqw] bg-(--ts-strong)")} />
          </span>
          <span className="flex h-[4.6cqw] items-center px-[1.2cqw]">
            <span className={cn(bar, "w-[13cqw] bg-(--ts-muted)")} />
          </span>
          <span className="flex h-[4.6cqw] items-center px-[1.2cqw]">
            <span className={cn(bar, "w-[8cqw] bg-(--ts-muted)")} />
          </span>
        </span>
        <span className="mt-auto flex items-center gap-[1.6cqw] px-[1.2cqw]">
          <span className="size-[4.4cqw] shrink-0 rounded-full bg-(--ts-strong)" />
          <span className={cn(bar, "w-[7cqw] bg-(--ts-muted)")} />
        </span>
      </span>
      <span className="mt-[3cqw] flex min-w-0 flex-1 flex-col overflow-hidden rounded-tl-[4cqw] bg-(--ts-panel) pl-[5cqw] pt-[5cqw] shadow-[0_0_0_1px_var(--ts-border)]">
        <span className="flex flex-col gap-[2cqw]">
          <span className={cn(bar, "w-[11cqw] bg-(--ts-strong)")} />
          <span className={cn(bar, "w-[19cqw] bg-(--ts-muted)")} />
        </span>
        <span className="mt-[5cqw] flex gap-[2.5cqw]">
          {[0, 1, 2].map((tile) => (
            <span
              key={tile}
              className="h-[12cqw] w-[19cqw] shrink-0 rounded-[2.4cqw] bg-(--ts-tile) shadow-[0_0_0_1px_var(--ts-border)]"
            />
          ))}
        </span>
        <span className="mt-[2.5cqw] h-[20cqw] w-[70cqw] shrink-0 rounded-[2.4cqw] bg-(--ts-tile) shadow-[0_0_0_1px_var(--ts-border)]" />
      </span>
    </span>
  );
}

const STEPS = new Map([
  ["ArrowRight", 1],
  ["ArrowDown", 1],
  ["ArrowLeft", -1],
  ["ArrowUp", -1],
]);

const ring =
  "pointer-events-none absolute -inset-[3.5px] rounded-[15.5px] border-[1.5px] transition-opacity duration-150 motion-reduce:transition-none";

export type ThemeSelectorProps = Omit<
  ComponentProps<"div">,
  "defaultValue" | "onChange"
> & {
  themes?: ThemeOption[];
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string, origin: { x: number; y: number }) => void;
  labels?: boolean;
  disabled?: boolean;
  itemClassName?: string;
};

export function ThemeSelector({
  themes = DEFAULT_THEMES,
  value,
  defaultValue,
  onChange,
  labels = true,
  disabled,
  className,
  itemClassName,
  ...props
}: ThemeSelectorProps) {
  const [uncontrolled, setUncontrolled] = useState(
    defaultValue ?? themes[0]?.value,
  );
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  const selected = value === undefined ? uncontrolled : value;
  const selectedIndex = themes.findIndex((theme) => theme.value === selected);

  const select = (next: string, element?: HTMLElement | null) => {
    if (next === selected) return;
    if (value === undefined) setUncontrolled(next);
    const box = element?.getBoundingClientRect();
    onChange?.(next, {
      x: box ? box.left + box.width / 2 : 0,
      y: box ? box.top + box.height / 2 : 0,
    });
  };

  const onKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const step = STEPS.get(event.key);
    let target: number;
    if (event.key === "Home") target = 0;
    else if (event.key === "End") target = themes.length - 1;
    else if (step) target = (index + step + themes.length) % themes.length;
    else return;
    event.preventDefault();
    items.current[target]?.focus();
    select(themes[target].value, items.current[target]);
  };

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      aria-disabled={disabled || undefined}
      data-slot="theme-selector"
      {...props}
      className={cn(
        "flex min-w-0 gap-4",
        disabled && "pointer-events-none opacity-50",
        className,
      )}
    >
      {themes.map((theme, index) => {
        const active = theme.value === selected;

        return (
          <div
            key={theme.value}
            data-slot="theme-selector-option"
            className="flex min-w-0 flex-col items-center gap-2.5"
          >
            <button
              ref={(el) => {
                items.current[index] = el;
              }}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={theme.label}
              tabIndex={(selectedIndex === -1 ? index === 0 : active) ? 0 : -1}
              disabled={disabled}
              data-slot="theme-selector-item"
              data-state={active ? "checked" : "unchecked"}
              onClick={(event) => select(theme.value, event.currentTarget)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "group relative aspect-[4/3] w-24 max-w-full cursor-pointer outline-none",
                itemClassName,
              )}
            >
              <span className="@container absolute inset-0 overflow-hidden rounded-xl bg-surface-2 transition-colors duration-150 group-hover:bg-surface-hover motion-reduce:transition-none">
                <Preview colors={theme.colors} />
                {theme.split && (
                  <span className="absolute inset-0 [clip-path:polygon(62%_0,100%_0,100%_100%,38%_100%)]">
                    <span className="@container absolute inset-0 bg-[#1d1d21]">
                      <Preview colors={theme.split} />
                    </span>
                  </span>
                )}
              </span>
              <span
                className={cn(
                  ring,
                  "border-border-strong opacity-0",
                  !active && "group-hover:opacity-100",
                )}
              />
              <span
                data-slot="theme-selector-ring"
                className={cn(
                  ring,
                  "border-primary",
                  active ? "opacity-100" : "opacity-0",
                )}
              />
              <span className="pointer-events-none absolute -inset-[7px] rounded-[19px] border-[1.5px] border-ring/0 transition-colors group-focus-visible:border-ring/60" />
            </button>
            {labels && (
              <span
                aria-hidden
                data-slot="theme-selector-label"
                className={cn(
                  "text-xs font-medium transition-colors duration-150 motion-reduce:transition-none",
                  active ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {theme.label}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default ThemeSelector;
