import Image from "next/image";
import { TOKEN_MAP } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export function TokenIcon({
  symbol,
  size = 20,
  className,
}: {
  symbol: string;
  size?: number;
  className?: string;
}) {
  const token = TOKEN_MAP[symbol];
  if (token?.logo) {
    const demo = token.group === "Demo markets";
    const badge = Math.max(8, Math.round(size * 0.42));
    return (
      <span
        aria-hidden
        className={cn("relative inline-block shrink-0", className)}
        style={{ width: size, height: size }}
      >
        <Image
          src={token.logo}
          alt=""
          width={size}
          height={size}
          unoptimized
          draggable={false}
          className="size-full rounded-full object-cover shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
        />
        {demo && (
          <span
            className="absolute -right-0.5 -bottom-0.5 grid place-items-center rounded-full bg-foreground font-bold leading-none text-background ring-1 ring-surface"
            style={{ width: badge, height: badge, fontSize: Math.max(6, Math.round(badge * 0.62)) }}
          >
            D
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold leading-none shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]",
        className,
      )}
      style={{
        width: size,
        height: size,
        background: token?.color ?? "var(--surface-2)",
        color: token?.ink ?? "var(--foreground)",
        fontSize: Math.max(8, Math.round(size * 0.44)),
      }}
    >
      {symbol.slice(0, 1)}
    </span>
  );
}

export function PairIcon({
  symbols,
  size = 20,
  className,
}: {
  symbols: string[];
  size?: number;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex shrink-0 items-center", className)}>
      {symbols.map((symbol, index) => (
        <span
          key={`${symbol}-${index}`}
          className="rounded-full ring-2 ring-surface"
          style={{ marginLeft: index === 0 ? 0 : -size * 0.32 }}
        >
          <TokenIcon symbol={symbol} size={size} />
        </span>
      ))}
    </span>
  );
}
