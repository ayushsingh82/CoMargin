import { PublicKey } from "@solana/web3.js";
import deployment from "../basket/deployment.json";
import { appSymbol } from "../tokens";

export type OracleKind = "pyth" | "mock";

export type MarketRef = {
  index: number;
  symbol: string;
  address: PublicKey;
  oracleKind: OracleKind;
  oracle: PublicKey;
  mirror?: string;
};

export const CLUSTER = deployment.cluster;
export const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || deployment.rpcUrl;
export const PROGRAM_ID = new PublicKey(deployment.programId);
export const CONFIG = new PublicKey(deployment.config);
export const USDC_MINT = new PublicKey(deployment.usdcMint);
export const VAULT = new PublicKey(deployment.vault);
export const LEVERAGE = deployment.leverage;
export const MMR_BPS = deployment.mmrBps;
/** Seconds an oracle price stays usable on-chain (config.max_price_age), written by `yarn setup`. */
export const MAX_PRICE_AGE: number = (deployment as { maxPriceAge?: number }).maxPriceAge ?? 120;
export const BASKET_TARGET = 255;
export const FAUCET_AMOUNT = 1_000;

export const MARKETS: MarketRef[] = deployment.markets.map((market) => ({
  index: market.index,
  symbol: appSymbol(market.symbol),
  oracleKind: market.oracleKind === "mock" ? "mock" : "pyth",
  address: new PublicKey(market.address),
  oracle: new PublicKey(market.oracle),
  mirror: (market as { mirror?: string }).mirror,
}));

export const MARKET_BY_SYMBOL: Record<string, MarketRef> = Object.fromEntries(
  MARKETS.map((market) => [market.symbol, market]),
);

export const MARKET_BY_ADDRESS: Record<string, MarketRef> = Object.fromEntries(
  MARKETS.map((market) => [market.address.toBase58(), market]),
);

export const isMirroredMarket = (symbol: string) => Boolean(MARKET_BY_SYMBOL[symbol]?.mirror);

export const isDemoMarket = (symbol: string) =>
  MARKET_BY_SYMBOL[symbol]?.oracleKind === "mock" && !isMirroredMarket(symbol);

export const TRADABLE_SYMBOLS = MARKETS.map((market) => market.symbol);
export const LIVE_SYMBOLS = TRADABLE_SYMBOLS.filter((symbol) => !isDemoMarket(symbol));
export const DEMO_SYMBOLS = TRADABLE_SYMBOLS.filter((symbol) => isDemoMarket(symbol));

export const explorerTx = (signature: string) =>
  `https://explorer.solana.com/tx/${signature}?cluster=${CLUSTER}`;

export const explorerAddress = (address: string) =>
  `https://explorer.solana.com/address/${address}?cluster=${CLUSTER}`;
