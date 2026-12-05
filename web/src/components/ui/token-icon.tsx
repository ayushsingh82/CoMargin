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
