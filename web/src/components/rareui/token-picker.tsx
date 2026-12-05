"use client";

import { Check, ChevronsUpDown, Search } from "lucide-react";
import {
  AnimatePresence,
  animate,
  motion,
  useReducedMotion,
  type AnimationPlaybackControls,
  type Transition,
  type Variants,
} from "motion/react";
import React, {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { cn } from "@/lib/utils";

export type PickerItem = {
  id: string;
  name: string;
  group?: string;
  icon?: React.ReactNode;
  description?: string;
  trailing?: React.ReactNode;
};

type Phase = "closed" | "open" | "closing";
type Point = { x: number; y: number };

const PANEL_RADIUS = 14;
const LIST_MAX_HEIGHT = 300;
const EDGE = 8;
const ROLL_STAGGER = 0.014;

const OPEN: Transition = { type: "spring", duration: 0.42, bounce: 0.14 };
const CLOSE: Transition = { type: "spring", duration: 0.36, bounce: 0.06 };
const SLIDE: Transition = { type: "spring", duration: 0.3, bounce: 0.12 };
const TRACK: Transition = { type: "spring", duration: 0.18, bounce: 0 };
const ROLL: Transition = { type: "spring", duration: 0.42, bounce: 0.1 };
const INSTANT: Transition = { duration: 0 };

const swapVariants: Variants = {
  enter: { opacity: 0, scale: 0.5, filter: "blur(4px)" },
  center: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.5, filter: "blur(4px)" },
};

function RollingText({ text, roll }: { text: string; roll: boolean }) {
  const seen: Record<string, number> = {};
  const letters = [...text].map((char) => {
    seen[char] = (seen[char] ?? 0) + 1;
    return { char, key: `${char}${seen[char]}` };
  });

  return (
    <span aria-hidden className="relative inline-flex whitespace-pre">
      <AnimatePresence mode="popLayout" initial={false}>
        {letters.map(({ char, key }, i) => (
          <motion.span
            key={key}
            layout={roll ? "position" : false}
            initial={{ opacity: 0, y: "0.7em", filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{
              opacity: 0,
              y: "-0.7em",
              filter: "blur(3px)",
              transition: roll ? { duration: 0.12 } : INSTANT,
            }}
            transition={roll ? { ...ROLL, delay: i * ROLL_STAGGER } : INSTANT}
          >
            {char}
          </motion.span>
        ))}
      </AnimatePresence>
    </span>
  );
}

export type TokenPickerProps = Omit<
  React.ComponentProps<"div">,
  "onChange" | "defaultValue" | "children"
> & {
  items: PickerItem[];
  value?: string;
  defaultValue?: string;
  onChange?: (id: string) => void;
  searchable?: boolean;
  label?: string;
  placeholder?: string;
  panelWidth?: number;
  triggerClassName?: string;
};

function TokenPicker({
  items,
  value,
  defaultValue,
  onChange,
  searchable = true,
  label = "Token",
  placeholder = "Search tokens",
  panelWidth = 264,
  triggerClassName,
  className,
  ...props
}: TokenPickerProps) {
  const reduced = !!useReducedMotion();
  const id = useId();
  const listId = `${id}-list`;
  const [inner, setInner] = useState(defaultValue ?? items[0]?.id);
  const selectedId = value ?? inner;
  const selected = items.find((item) => item.id === selectedId) ?? items[0];

  const [phase, setPhase] = useState<Phase>("closed");
  const [foldTo, setFoldTo] = useState<string | undefined>(undefined);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const triggerIconRef = useRef<HTMLSpanElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const highlightRef = useRef<HTMLDivElement>(null);
  const highlightPlacedRef = useRef(false);
  const placeRef = useRef<Point>({ x: 0, y: 0 });
  const heightRef = useRef(0);
  const runningRef = useRef<AnimationPlaybackControls[]>([]);

  const open = phase === "open";
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? items.filter((item) =>
          `${item.name} ${item.description ?? ""} ${item.group ?? ""}`
            .toLowerCase()
            .includes(q),
        )
      : items;
  }, [items, query]);
  const detailed = items.some((item) => item.description);
  const current = filtered[active];

  const show = () => {
    if (phase !== "closed") {
      return;
    }
    setQuery("");
    setActive(Math.max(0, items.indexOf(selected)));
    setPhase("open");
  };

  const close = (
    to: string | undefined,
    refocus: "keyboard" | "pointer" | false,
  ) => {
    if (phase !== "open") {
      return;
    }
    setFoldTo(to);
    setPhase(reduced ? "closed" : "closing");
    if (refocus) {
      triggerRef.current?.focus({
        preventScroll: true,
        focusVisible: refocus === "keyboard",
      } as FocusOptions);
    }
  };

  const choose = (item: PickerItem, via: "keyboard" | "pointer") => {
    if (value === undefined) {
      setInner(item.id);
    }
    if (item.id !== selectedId) {
      onChange?.(item.id);
    }
    setPicked(item.id);
    close(item.id, via);
  };

  useLayoutEffect(() => {
    const root = rootRef.current;
    const trigger = triggerRef.current;
    const pillIcon = triggerIconRef.current;
    const surface = surfaceRef.current;
    const content = contentRef.current;
    const list = listRef.current;
    if (
      phase === "closed" ||
      !root ||
      !trigger ||
      !pillIcon ||
      !surface ||
      !content ||
      !list
    ) {
      return;
    }

    const pillWidth = trigger.offsetWidth;
    const pillHeight = trigger.offsetHeight;
    const height = content.offsetHeight;
    const rootRect = root.getBoundingClientRect();
    const scale = rootRect.width / root.offsetWidth || 1;

    const alignTo = (row: Element | null | undefined): Point | null => {
      const icon = row?.querySelector('[data-slot="token-picker-icon"]');
      if (!row || !icon) {
        return null;
      }
      const box = content.getBoundingClientRect();
      const rowRect = row.getBoundingClientRect();
      return {
        x:
          (pillIcon.getBoundingClientRect().left -
            rootRect.left -
            (icon.getBoundingClientRect().left - box.left)) /
          scale,
        y: pillHeight / 2 - (rowRect.top + rowRect.height / 2 - box.top) / scale,
      };
    };
    const pillWindow = (at: Point) => {
      const top = -at.y;
      const left = -at.x;
      const right = panelWidth - left - pillWidth;
      const bottom = height - top - pillHeight;
      return `inset(${top}px ${right}px ${bottom}px ${left}px round ${pillHeight / 2}px)`;
    };
    const fullWindow = `inset(0px 0px 0px 0px round ${PANEL_RADIUS}px)`;

    runningRef.current.forEach((control) => control.stop());
    runningRef.current = [];

    if (phase === "open") {
      const row = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (row && list.scrollHeight > list.clientHeight) {
        list.scrollTop =
          row.offsetTop - list.clientHeight / 2 + row.offsetHeight / 2;
      }
      const aligned = alignTo(row) ?? { x: 0, y: 0 };
      const place = {
        x: Math.max(
          (EDGE - rootRect.left) / scale,
          Math.min(
            aligned.x,
            (window.innerWidth - EDGE - rootRect.left) / scale - panelWidth,
          ),
        ),
        y: Math.max(
          (EDGE - rootRect.top) / scale,
          Math.min(
            aligned.y,
            (window.innerHeight - EDGE - rootRect.top) / scale - height,
          ),
        ),
      };
      placeRef.current = place;
      heightRef.current = height;
      content.style.transform = `translateX(${place.x}px) translateY(${place.y}px)`;
      (searchable ? inputRef.current : list)?.focus({ preventScroll: true });

      if (reduced) {
        content.style.clipPath = fullWindow;
        Object.assign(surface.style, {
          left: `${place.x}px`,
          top: `${place.y}px`,
          width: `${panelWidth}px`,
          height: `${height}px`,
          borderRadius: `${PANEL_RADIUS}px`,
          opacity: "1",
        });
        return;
      }
      content.style.clipPath = pillWindow(place);
      runningRef.current = [
        animate(content, { clipPath: fullWindow }, OPEN),
        animate(
          surface,
          {
            left: [0, place.x],
            top: [0, place.y],
            width: [pillWidth, panelWidth],
            height: [pillHeight, height],
            borderRadius: [pillHeight / 2, PANEL_RADIUS],
          },
          OPEN,
        ),
        animate(surface, { opacity: [0, 1] }, { duration: 0.12 }),
      ];
      return;
    }

    const from = placeRef.current;
    const row = foldTo
      ? list.querySelector(`[data-id="${CSS.escape(foldTo)}"]`)
      : null;
    const rowRect = row?.getBoundingClientRect();
    const listRect = list.getBoundingClientRect();
    const visible =
      rowRect &&
      rowRect.top >= listRect.top - 1 &&
      rowRect.bottom <= listRect.bottom + 1;
    const aligned = visible ? alignTo(row) : null;
    const to = aligned ?? from;
    runningRef.current = [
      animate(
        content,
        { x: [from.x, to.x], y: [from.y, to.y], clipPath: pillWindow(to) },
        CLOSE,
      ),
      animate(content, { opacity: aligned ? 1 : 0 }, { duration: 0.12 }),
      animate(
        surface,
        {
          left: 0,
          top: 0,
          width: pillWidth,
          height: pillHeight,
          borderRadius: pillHeight / 2,
        },
        CLOSE,
      ),
      animate(surface, { opacity: 0 }, { duration: 0.2, delay: 0.1 }),
    ];
    const finish = runningRef.current;
    Promise.all(finish.map((control) => control.finished)).then(() => {
      if (runningRef.current === finish) {
        setPhase("closed");
      }
    });
  }, [phase, foldTo, reduced, searchable, panelWidth]);

  useEffect(
    () => () => runningRef.current.forEach((control) => control.stop()),
    [],
  );

  useEffect(() => {
    const content = contentRef.current;
    const surface = surfaceRef.current;
    if (!open || !content || !surface) {
      return;
    }
    const observer = new ResizeObserver(() => {
      const height = content.offsetHeight;
      if (height !== heightRef.current) {
        heightRef.current = height;
        animate(surface, { height }, reduced ? INSTANT : SLIDE);
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [open, reduced]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        close(selectedId, false);
      }
    };
    const resize = () => close(selectedId, false);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("resize", resize);
    };
  });

  useLayoutEffect(() => {
    const highlight = highlightRef.current;
    const row = listRef.current?.querySelector<HTMLElement>(
      `[data-index="${active}"]`,
    );
    if (!highlight) {
      highlightPlacedRef.current = false;
      return;
    }
    if (!row || phase === "closing") {
      animate(highlight, { opacity: 0 }, reduced ? INSTANT : { duration: 0.15 });
      return;
    }
    const target = { y: row.offsetTop, height: row.offsetHeight, opacity: 1 };
    animate(
      highlight,
      target,
      highlightPlacedRef.current && !reduced ? TRACK : INSTANT,
    );
    highlightPlacedRef.current = true;
  }, [active, filtered, phase, reduced]);

  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    if (!open || !list || !row) {
      return;
    }
    if (row.offsetTop < list.scrollTop) {
      list.scrollTop = row.offsetTop - 6;
    } else if (
      row.offsetTop + row.offsetHeight >
      list.scrollTop + list.clientHeight
    ) {
      list.scrollTop =
        row.offsetTop + row.offsetHeight - list.clientHeight + 6;
    }
  }, [active, open]);

  const onPanelKey = (event: React.KeyboardEvent) => {
    const count = filtered.length;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (count) {
        setActive(
          (n) => (n + (event.key === "ArrowDown" ? 1 : -1) + count) % count,
        );
      }
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : Math.max(0, count - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (current) {
        choose(current, "keyboard");
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      close(selectedId, "keyboard");
    } else if (event.key === "Tab") {
      close(selectedId, false);
    }
  };

  const onTriggerKey = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      show();
    }
  };

  let index = -1;
  const groups: {
    group?: string;
    items: { item: PickerItem; index: number }[];
  }[] = [];
  for (const item of filtered) {
    index += 1;
    const last = groups[groups.length - 1];
    if (last && last.group === item.group) {
      last.items.push({ item, index });
    } else {
      groups.push({ group: item.group, items: [{ item, index }] });
    }
  }

  if (!selected) {
    return null;
  }

  const roll = !reduced && selected.id !== picked;

  return (
    <div
      ref={rootRef}
      data-slot="token-picker"
      className={cn("relative inline-flex", className)}
      {...props}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`${label}: ${selected.name}`}
        onClick={() => (open ? close(selectedId, "pointer") : show())}
        onKeyDown={onTriggerKey}
        className={cn(
          "flex h-8 cursor-pointer items-center gap-2 rounded-full pr-2 pl-2 text-[13px] font-medium text-foreground outline-none transition-colors hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-ring/40",
          phase !== "closed" && "opacity-0",
          triggerClassName,
        )}
      >
        <span ref={triggerIconRef} className="grid size-5 place-items-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={selected.id}
              variants={swapVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={roll ? ROLL : INSTANT}
              className="col-start-1 row-start-1 grid size-5 place-items-center"
            >
              {selected.icon}
            </motion.span>
          </AnimatePresence>
        </span>
        <RollingText text={selected.name} roll={roll} />
        <motion.span
          className="grid place-items-center"
          animate={{ opacity: phase === "closed" ? 0.45 : 0 }}
          transition={
            reduced || phase !== "closed" ? INSTANT : { duration: 0.25 }
          }
        >
          <ChevronsUpDown className="size-3.5" />
        </motion.span>
      </button>

      {phase !== "closed" && (
        <>
          <div
            ref={surfaceRef}
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 z-50 border border-border bg-raised opacity-0 shadow-[0_12px_40px_-12px_rgba(0,0,0,0.25)] dark:shadow-[0_12px_40px_-12px_rgba(0,0,0,0.7)]"
          />
          <div
            ref={contentRef}
            data-slot="token-picker-panel"
            onKeyDown={onPanelKey}
            className={cn(
              "absolute top-0 left-0 z-50 flex flex-col [clip-path:inset(50%)]",
              phase === "closing" && "pointer-events-none",
            )}
            style={{ width: panelWidth }}
          >
            {searchable && (
              <div className="flex h-10 items-center gap-2 border-b border-border px-3.5 text-faint">
                <Search className="size-3.5 shrink-0" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                  }}
                  placeholder={placeholder}
                  role="combobox"
                  aria-expanded={open}
                  aria-controls={listId}
                  aria-activedescendant={
                    current ? `${id}-option-${active}` : undefined
                  }
                  aria-label={placeholder}
                  className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-faint"
                />
              </div>
            )}

            <div
              ref={listRef}
              id={listId}
              role="listbox"
              tabIndex={searchable ? undefined : -1}
              aria-label={label}
              aria-activedescendant={
                !searchable && current ? `${id}-option-${active}` : undefined
              }
              className="relative overflow-y-auto p-1.5 outline-none [scrollbar-width:none]"
              style={{ maxHeight: LIST_MAX_HEIGHT }}
            >
              <div
                ref={highlightRef}
                aria-hidden
                className="pointer-events-none absolute top-0 right-1.5 left-1.5 rounded-[10px] bg-surface-hover opacity-0"
              />
              {groups.map((group, g) => (
                <div
                  key={`${group.group ?? ""}-${g}`}
                  role="group"
                  aria-label={group.group}
                >
                  {group.group && (
                    <div className="px-2.5 pt-2 pb-1 text-[11px] font-medium text-faint">
                      {group.group}
                    </div>
                  )}
                  {group.items.map(({ item, index: i }) => {
                    const isSelected = item.id === selected.id;
                    return (
                      <div
                        key={item.id}
                        id={`${id}-option-${i}`}
                        role="option"
                        aria-selected={isSelected}
                        data-id={item.id}
                        data-index={i}
                        onPointerMove={() => setActive(i)}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => choose(item, "pointer")}
                        className={cn(
                          "relative flex h-9 cursor-pointer items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-medium transition-colors",
                          i === active || item.id === foldTo
                            ? "text-foreground"
                            : "text-muted-foreground",
                        )}
                      >
                        <span
                          data-slot="token-picker-icon"
                          className="relative grid size-5 shrink-0 place-items-center"
                        >
                          {item.icon}
                        </span>
                        <span className="relative min-w-0 flex-1 truncate">
                          {item.name}
                        </span>
                        {item.trailing != null && (
                          <span className="relative shrink-0 font-mono text-[11px] text-faint">
                            {item.trailing}
                          </span>
                        )}
                        {isSelected && (
                          <Check
                            className={cn(
                              "relative size-3.5 shrink-0 opacity-60 transition-opacity duration-150",
                              phase === "closing" && "opacity-0",
                            )}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
              {!filtered.length && (
                <div className="px-2.5 py-6 text-center text-[13px] text-faint">
                  No tokens match
                </div>
              )}
            </div>

            {detailed && current && (
              <div className="flex flex-col gap-1.5 border-t border-border px-3.5 py-2.5 text-[12px] text-faint">
                <span className="relative grid">
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span
                      key={current.id}
                      initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      exit={{ opacity: 0, y: -4, filter: "blur(3px)" }}
                      transition={reduced ? INSTANT : SLIDE}
                      className="col-start-1 row-start-1 truncate text-muted-foreground"
                    >
                      {current.description ?? current.name}
                    </motion.span>
                  </AnimatePresence>
                </span>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export { TokenPicker };
export default TokenPicker;
