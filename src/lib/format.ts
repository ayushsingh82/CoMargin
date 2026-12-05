const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});

const plain = new Map<number, Intl.NumberFormat>();

function fixed(decimals: number) {
  let formatter = plain.get(decimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    plain.set(decimals, formatter);
  }
  return formatter;
}

export function priceDecimals(price: number) {
  const value = Math.abs(price);
  if (!Number.isFinite(value) || value === 0) return 2;
  if (value >= 100) return 2;
  if (value >= 10) return 3;
  if (value >= 1) return 4;
  if (value >= 0.01) return 5;
  return Math.min(10, Math.ceil(-Math.log10(value)) + 3);
}

export function formatPrice(price: number | null | undefined) {
  if (price == null || !Number.isFinite(price)) return "-";
  return fixed(priceDecimals(price)).format(price);
}

export function formatUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "-";
  return usd.format(value);
}

export function formatSignedUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "-";
  const sign = value > 0.004 ? "+" : value < -0.004 ? "-" : "";
  return `${sign}${usd.format(Math.abs(value))}`;
}

export function formatCompactUsd(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "-";
  return compactUsd.format(value);
}

export function formatPct(value: number | null | undefined, decimals = 2) {
  if (value == null || !Number.isFinite(value)) return "-";
  const text = fixed(decimals).format(Math.abs(value) * 100);
  const zero = Number(text.replace(/,/g, "")) === 0;
  const sign = zero ? "" : value > 0 ? "+" : "-";
  return `${sign}${text}%`;
}

export function formatAmount(value: number | null | undefined, decimals = 4) {
  if (value == null || !Number.isFinite(value)) return "-";
  const magnitude = Math.abs(value);
  const places = magnitude >= 1000 ? 2 : magnitude >= 1 ? decimals : 6;
  return fixed(places).format(value);
}

export function formatNumber(value: number, decimals = 2) {
  return fixed(decimals).format(value);
}

export function shortAddress(address: string, chars = 4) {
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function toneOf(value: number) {
  if (value > 0.004) return "up" as const;
  if (value < -0.004) return "down" as const;
  return "flat" as const;
}

export function formatAge(seconds: number) {
  if (seconds < 90) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 90) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? `${hours}h ${minutes % 60}m` : `${Math.floor(hours / 24)}d`;
}
