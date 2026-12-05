export type TokenGroup = "Majors" | "Layer 1s" | "Oracles and DeFi" | "Memes";

export type Token = {
  symbol: string;
  name: string;
  group: TokenGroup;
  pythId: string;
  coinbase: string;
  color: string;
  ink: string;
};

export const TOKENS: Token[] = [
  {
    symbol: "SOL",
    name: "Solana",
    group: "Majors",
    pythId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d",
    coinbase: "SOL-USD",
    color: "linear-gradient(135deg, #9945ff 0%, #19fb9b 100%)",
    ink: "#ffffff",
  },
  {
    symbol: "BTC",
    name: "Bitcoin",
    group: "Majors",
    pythId: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43",
    coinbase: "BTC-USD",
    color: "#f7931a",
    ink: "#ffffff",
  },
  {
    symbol: "ETH",
    name: "Ethereum",
    group: "Majors",
    pythId: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace",
    coinbase: "ETH-USD",
    color: "#627eea",
    ink: "#ffffff",
  },
  {
    symbol: "AVAX",
    name: "Avalanche",
    group: "Layer 1s",
    pythId: "93da3352f9f1d105fdfe4971cfa80e9dd777bfc5d0f683ebb6e1294b92137bb7",
    coinbase: "AVAX-USD",
    color: "#e84142",
    ink: "#ffffff",
  },
  {
    symbol: "SUI",
    name: "Sui",
    group: "Layer 1s",
    pythId: "23d7315113f5b1d3ba7a83604c44b94d79f4fd69af77f804fc7f920a6dc65744",
    coinbase: "SUI-USD",
    color: "#4da2ff",
    ink: "#ffffff",
  },
  {
    symbol: "HYPE",
    name: "Hyperliquid",
    group: "Layer 1s",
    pythId: "4279e31cc369bbcc2faf022b382b080e32a8e689ff20fbc530d2a603eb6cd98b",
    coinbase: "HYPE-USD",
    color: "#97fce4",
    ink: "#072721",
  },
  {
    symbol: "LINK",
    name: "Chainlink",
    group: "Oracles and DeFi",
    pythId: "8ac0c70fff57e9aefdf5edf44b51d62c2d433653cbb2cf5cc06bb115af04d221",
    coinbase: "LINK-USD",
    color: "#2a5ada",
    ink: "#ffffff",
  },
  {
    symbol: "PYTH",
    name: "Pyth Network",
    group: "Oracles and DeFi",
    pythId: "0bbf28e9a841a1cc788f6a361b17ca072d0ea3098a1e5df1c3922d06719579ff",
    coinbase: "PYTH-USD",
    color: "#7142cf",
    ink: "#ffffff",
  },
  {
    symbol: "JTO",
    name: "Jito",
    group: "Oracles and DeFi",
    pythId: "b43660a5f790c69354b0729a5ef9d50d68f1df92107540210b9cccba1f947cc2",
    coinbase: "JTO-USD",
    color: "#1f2b23",
    ink: "#9ff2b8",
  },
  {
    symbol: "DOGE",
    name: "Dogecoin",
    group: "Memes",
    pythId: "dcef50dd0a4cd2dcc17e45df1676dcb336a11a61c69df7a0299b0150c672d25c",
    coinbase: "DOGE-USD",
    color: "#c2a633",
    ink: "#ffffff",
  },
  {
    symbol: "WIF",
    name: "dogwifhat",
    group: "Memes",
    pythId: "4ca4beeca86f0d164160323817a4e42b10010a724c2217c6ee41b54cd4cc61fc",
    coinbase: "WIF-USD",
    color: "#b8865b",
    ink: "#ffffff",
  },
  {
    symbol: "BONK",
    name: "Bonk",
    group: "Memes",
    pythId: "72b021217ca3fe68922a19aaf990109cb9d84e9ad004b4d2025ad6f529314419",
    coinbase: "BONK-USD",
    color: "#f8a100",
    ink: "#2b1a00",
  },
];

export const TOKEN_MAP: Record<string, Token> = Object.fromEntries(
  TOKENS.map((token) => [token.symbol, token]),
);

export const SYMBOLS = TOKENS.map((token) => token.symbol);

export const DEFAULT_PAIR: [string, string] = ["AVAX", "LINK"];

export const BY_PYTH_ID: Record<string, string> = Object.fromEntries(
  TOKENS.map((token) => [token.pythId, token.symbol]),
);

export const BY_COINBASE: Record<string, string> = Object.fromEntries(
  TOKENS.map((token) => [token.coinbase, token.symbol]),
);
