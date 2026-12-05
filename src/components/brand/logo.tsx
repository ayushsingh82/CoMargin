import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-6", className)}>
      <circle cx="11.6" cy="12.2" r="5.4" fill="var(--leg-a)" />
      <circle cx="20.4" cy="12.2" r="5.4" fill="var(--leg-b)" />
      <path
        d="M3.5 16.4h25l-2.3 9.2a4.2 4.2 0 0 1-4.1 3.2H9.9a4.2 4.2 0 0 1-4.1-3.2z"
        fill="currentColor"
      />
      <path
        d="M9.2 20.6h13.6"
        stroke="var(--background)"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.55"
      />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-foreground", className)}>
      <LogoMark />
      {!compact && (
        <span className="text-[15px] font-semibold tracking-[-0.02em]">{site.name}</span>
      )}
    </span>
  );
}
