import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Hint({
  children,
  className,
  side = "top",
}: {
  children: ReactNode;
  className?: string;
  side?: "top" | "bottom";
}) {
  return (
    <span className={cn("group/hint relative inline-flex", className)}>
      <button
        type="button"
        aria-label="More info"
        className="inline-grid cursor-help place-items-center rounded-full text-faint outline-none transition-colors hover:text-muted-foreground focus-visible:text-foreground"
      >
        <Info className="size-3" />
      </button>
      <span
        role="tooltip"
        className={cn(
          "elevated pointer-events-none absolute left-1/2 z-50 w-56 -translate-x-1/2 rounded-lg px-3 py-2 text-left text-[12px] font-normal leading-[1.45] text-muted-foreground opacity-0 transition-opacity duration-150 group-hover/hint:opacity-100 group-focus-within/hint:opacity-100",
          side === "top" ? "bottom-[calc(100%+6px)]" : "top-[calc(100%+6px)]",
        )}
      >
        {children}
      </span>
    </span>
  );
}
