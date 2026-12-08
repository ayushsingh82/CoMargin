import deployment from "./basket/deployment.json";

export type TokenGroup = "Pyth markets" | "Coinbase-priced markets" | "Demo markets";

export type Token = {
  symbol: string;
  name: string;
  group: TokenGroup;
  pythId?: string;
  coinbase?: string;
  color: string;
  ink: string;
  /** Official logo in /public/tokens (demo markets reuse their token's logo). */
  logo?: string;
};

const APP_SYMBOLS: Record<string, string> = { "SOL-D": "SOL/USDC", "ETH-D": "ETH/USDC" };

export const appSymbol = (symbol: string) => APP_SYMBOLS[symbol] ?? symbol;

export const unitOf = (symbol: string) => symbol.split("/")[0];

const CATALOG: Token[] = [
  {
    symbol: "SOL",
    name: "Solana",
    group: "Pyth markets",
    pythId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
    coinbase: "SOL-USD",
    color: "linear-gradient(135deg, #9945ff 0%, #19fb9b 100%)",
    ink: "#ffffff",
    logo: "/tokens/sol.png",
  },
  {
    symbol: "BTC",
    name: "Bitcoin",
    group: "Pyth markets",
    pythId: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
    coinbase: "BTC-USD",
    color: "#f7931a",
    ink: "#ffffff",
    logo: "/tokens/btc.svg",
  },
  {
    symbol: "ETH",
    name: "Ethereum",
    group: "Pyth markets",
    pythId: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
    coinbase: "ETH-USD",
    color: "#627eea",
    ink: "#ffffff",
    logo: "/tokens/eth.svg",
  },
  {
    symbol: "XRP",
    name: "XRP",
    group: "Coinbase-priced markets",
    coinbase: "XRP-USD",
    color: "#23292f",
    ink: "#ffffff",
  },
  {
    symbol: "LINK",
    name: "Chainlink",
    group: "Coinbase-priced markets",
    coinbase: "LINK-USD",
    color: "#2a5ada",
    ink: "#ffffff",
  },
  {
    symbol: "AVAX",
    name: "Avalanche",
    group: "Coinbase-priced markets",
    coinbase: "AVAX-USD",
    color: "#e84142",
    ink: "#ffffff",
  },
  {
    symbol: "SUI",
    name: "Sui",
    group: "Coinbase-priced markets",
    coinbase: "SUI-USD",
    color: "#4da2ff",
    ink: "#ffffff",
  },
  {
    symbol: "HYPE",
    name: "Hyperliquid",
    group: "Coinbase-priced markets",
    coinbase: "HYPE-USD",
    color: "#97fce4",
    ink: "#0f1a1f",
  },
  // Demo markets (admin-set prices) are hidden so the app lists real price feeds only.
  // Uncomment to bring them back for a scripted price-move demo.
  // {
  //   symbol: "SOL/USDC",
  //   name: "Solana demo market",
  //   group: "Demo markets",
  //   color: "linear-gradient(135deg, #9945ff 0%, #19fb9b 100%)",
  //   ink: "#ffffff",
  //   logo: "/tokens/sol.png",
  // },
  // {
  //   symbol: "ETH/USDC",
  //   name: "Ethereum demo market",
  //   group: "Demo markets",
  //   color: "#627eea",
  //   ink: "#ffffff",
  //   logo: "/tokens/eth.svg",
  // },
];

const LISTED = new Set(deployment.markets.map((market) => appSymbol(market.symbol)));

export const TOKENS = CATALOG.filter((token) => LISTED.has(token.symbol));

export const TOKEN_MAP: Record<string, Token> = Object.fromEntries(
  TOKENS.map((token) => [token.symbol, token]),
);

export const SYMBOLS = TOKENS.map((token) => token.symbol);

export const FEED_SYMBOLS = TOKENS.filter((token) => token.pythId || token.coinbase).map((token) => token.symbol);

export const DEFAULT_PAIR: [string, string] = ["SOL", "BTC"];

export const BY_PYTH_ID: Record<string, string> = Object.fromEntries(
  TOKENS.flatMap((token) => (token.pythId ? [[token.pythId, token.symbol]] : [])),
);

export const BY_COINBASE: Record<string, string> = Object.fromEntries(
  TOKENS.flatMap((token) => (token.coinbase ? [[token.coinbase, token.symbol]] : [])),
);
