/**
 * Convert accounts fetched with the Anchor client (program.account.basket.fetch, etc.)
 * into the UI shapes in types.ts. Works on Anchor's decoded objects: BN fields,
 * PublicKey fields and `{ long: {} }`-style enums.
 */
import type { Basket, BasketStatus, Direction, Leg, Market, OracleKind, ProtocolConfig } from "./types";

type BNLike = { toString(): string };
type KeyLike = { toBase58(): string };
type EnumLike = Record<string, unknown>;

const big = (v: BNLike) => BigInt(v.toString());
const key = (v: KeyLike) => v.toBase58();
const variant = <T extends string>(e: EnumLike) => Object.keys(e)[0] as T;
const symbol = (bytes: number[]) =>
  String.fromCharCode(...bytes.filter((b) => b !== 0));

interface RawLeg {
  market: KeyLike;
  size: BNLike;
  entryPrice: BNLike;
  margin: BNLike;
  tpPrice: BNLike;
  slPrice: BNLike;
  isOpen: boolean;
}

export function legFromChain(l: RawLeg): Leg {
  return {
    market: key(l.market),
    size: big(l.size),
    entryPrice: big(l.entryPrice),
    margin: big(l.margin),
    tpPrice: big(l.tpPrice),
    slPrice: big(l.slPrice),
    isOpen: l.isOpen,
  };
}

export function basketFromChain(
  address: KeyLike,
  b: {
    owner: KeyLike;
    id: BNLike;
    direction: EnumLike;
    status: EnumLike;
    leverage: number;
    deposit: BNLike;
    collateral: BNLike;
    legs: RawLeg[];
    tpPnl: BNLike;
    slPnl: BNLike;
    openedAt: BNLike;
  },
): Basket {
  return {
    address: key(address),
    owner: key(b.owner),
    id: big(b.id),
    direction: variant<Direction>(b.direction),
    status: variant<BasketStatus>(b.status),
    leverage: b.leverage,
    deposit: big(b.deposit),
    collateral: big(b.collateral),
    legs: [legFromChain(b.legs[0]), legFromChain(b.legs[1])],
    tpPnl: big(b.tpPnl),
    slPnl: big(b.slPnl),
    openedAt: Number(b.openedAt.toString()),
  };
}

export function marketFromChain(
  address: KeyLike,
  m: { index: number; symbol: number[]; oracleKind: EnumLike; oracle: KeyLike; oiLong: BNLike; oiShort: BNLike },
): Market {
  return {
    address: key(address),
    index: m.index,
    symbol: symbol(m.symbol),
    oracleKind: variant<OracleKind>(m.oracleKind),
    oracle: key(m.oracle),
    oiLong: big(m.oiLong),
    oiShort: big(m.oiShort),
  };
}

export function configFromChain(c: {
  admin: KeyLike;
  usdcMint: KeyLike;
  vault: KeyLike;
  leverage: number;
  mmrBps: number;
  liqRewardBps: number;
  maxPriceAge: number;
  faucetCap: BNLike;
  marketCount: number;
}): ProtocolConfig {
  return {
    admin: key(c.admin),
    usdcMint: key(c.usdcMint),
    vault: key(c.vault),
    leverage: c.leverage,
    mmrBps: c.mmrBps,
    liqRewardBps: c.liqRewardBps,
    maxPriceAge: c.maxPriceAge,
    faucetCap: big(c.faucetCap),
    marketCount: c.marketCount,
  };
}
