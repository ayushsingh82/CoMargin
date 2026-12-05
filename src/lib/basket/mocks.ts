/**
 * Mock data for building the UI before wiring the program.
 * Same shapes the real program returns (see types.ts / fromChain.ts).
 */

import { fromNumber as usd, sizeForNotional } from "./basketMath";
import type { Basket, Market, ProtocolConfig } from "./types";

export const MOCK_CONFIG: ProtocolConfig = {
  admin: "Admin1111111111111111111111111111111111111",
  usdcMint: "Usdc1111111111111111111111111111111111111",
  vault: "Vau1t111111111111111111111111111111111111",
  leverage: 3,
  mmrBps: 500,
  liqRewardBps: 100,
  maxPriceAge: 120,
  faucetCap: usd(10_000),
  marketCount: 2,
};

export const MOCK_MARKETS: Market[] = [
  { address: "SoLMarket11111111111111111111111111111111", index: 0, symbol: "SOL", oracleKind: "pyth", oracle: "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE", oiLong: 0n, oiShort: 0n },
  { address: "EthMarket11111111111111111111111111111111", index: 1, symbol: "ETH", oracleKind: "pyth", oracle: "42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC", oiLong: 0n, oiShort: 0n },
];

const leg = (market: string, margin: number, entry: number) => ({
  market,
  size: sizeForNotional(usd(margin * 3), usd(entry)),
  entryPrice: usd(entry),
  margin: usd(margin),
  tpPrice: 0n,
  slPrice: 0n,
  isOpen: true,
});

/** $100 long basket, $50 SOL @ $100 + $50 ETH @ $2000, 3x. */
export const MOCK_BASKET: Basket = {
  address: "Basket1111111111111111111111111111111111111",
  owner: "Owner11111111111111111111111111111111111111",
  id: 1n,
  direction: "long",
  status: "open",
  leverage: 3,
  deposit: usd(100),
  collateral: usd(100),
  legs: [leg(MOCK_MARKETS[0].address, 50, 100), leg(MOCK_MARKETS[1].address, 50, 2000)],
  tpPnl: 0n,
  slPnl: 0n,
  openedAt: 1765000000,
};

/** Prices for the "profit protects the other leg" demo moment: SOL +40%, ETH -90%. */
export const MOCK_PRICES_PROTECTED: [bigint, bigint] = [usd(140), usd(200)];
