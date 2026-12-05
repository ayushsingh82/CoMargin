/**
 * Shared helpers for setup, smoke and keeper scripts.
 *
 * Env:
 *   RPC_URL       default https://api.devnet.solana.com
 *   ANCHOR_WALLET default ~/.config/solana/id.json
 */
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { readFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import type { Basket } from "../target/types/basket";

const IDL = JSON.parse(readFileSync(join(__dirname, "../target/idl/basket.json"), "utf8"));

export const RPC_URL = process.env.RPC_URL ?? "https://api.devnet.solana.com";
export const USD = 1_000_000;

export function loadProgram() {
  const walletPath = process.env.ANCHOR_WALLET ?? join(homedir(), ".config/solana/id.json");
  const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(walletPath, "utf8"))));
  const connection = new Connection(RPC_URL, "confirmed");
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(kp), { commitment: "confirmed" });
  anchor.setProvider(provider);
  const program = new Program<Basket>(IDL, provider);
  return { program, provider, wallet: kp, connection };
}

export function pdas(programId: PublicKey) {
  const pda = (...seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, programId)[0];
  return {
    config: pda(Buffer.from("config")),
    usdcMint: pda(Buffer.from("usdc")),
    vault: pda(Buffer.from("vault")),
    market: (i: number) => pda(Buffer.from("market"), Buffer.from([i])),
    mock: (market: PublicKey) => pda(Buffer.from("mock"), market.toBuffer()),
    basket: (owner: PublicKey, id: number | bigint) => {
      const b = Buffer.alloc(8);
      b.writeBigUInt64LE(BigInt(id));
      return pda(Buffer.from("basket"), owner.toBuffer(), b);
    },
  };
}

/** Markets the setup script creates, in index order. */
export const MARKETS: (
  | { symbol: string; kind: "pyth"; priceUpdate: string; feedId: string }
  | { symbol: string; kind: "mock"; price: number }
)[] = [
  { symbol: "SOL", kind: "pyth", priceUpdate: "7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE", feedId: "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d" },
  { symbol: "ETH", kind: "pyth", priceUpdate: "42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC", feedId: "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace" },
  { symbol: "BTC", kind: "pyth", priceUpdate: "4cSM2e6rvbGQUFiJbqytoVMi5GgghSMr8LwVrT9VPSPo", feedId: "e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43" },
  // Admin-priced demo markets: lets the demo move a price on purpose to show liquidation / TP live.
  { symbol: "SOL-D", kind: "mock", price: 100 },
  { symbol: "ETH-D", kind: "mock", price: 2000 },
];

const PYTH_DISC = Buffer.from("22f123639d7ef4cd", "hex");

/** Read a market's price (6 decimals) client-side, same rules as the program's oracle.rs. */
export async function readPrice(
  program: Program<Basket>,
  market: { oracleKind: object; oracle: PublicKey; feedId: number[] },
): Promise<{ price: bigint; publishTime: number }> {
  if ("mock" in market.oracleKind) {
    const m = await program.account.mockOracle.fetch(market.oracle);
    return { price: BigInt(m.price.toString()), publishTime: m.publishTime.toNumber() };
  }
  const acc = await program.provider.connection.getAccountInfo(market.oracle);
  if (!acc) throw new Error(`price account ${market.oracle.toBase58()} not found`);
  const d = acc.data;
  if (!d.subarray(0, 8).equals(PYTH_DISC) || d[40] !== 1) throw new Error("not a verified PriceUpdateV2");
  if (!d.subarray(41, 73).equals(Buffer.from(market.feedId))) throw new Error("feed id mismatch");
  const raw = d.readBigInt64LE(73);
  const expo = d.readInt32LE(89);
  const publishTime = Number(d.readBigInt64LE(93));
  const shift = 6 + expo;
  const price = shift >= 0 ? raw * 10n ** BigInt(shift) : raw / 10n ** BigInt(-shift);
  return { price, publishTime };
}

export const symbolOf = (bytes: number[]) => Buffer.from(bytes).toString("utf8").replace(/\0+$/, "");
