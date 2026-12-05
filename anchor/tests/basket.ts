import * as anchor from "@coral-xyz/anchor";
import { BN, Program } from "@coral-xyz/anchor";
import { Keypair, PublicKey } from "@solana/web3.js";
import { getAccount, getAssociatedTokenAddressSync, getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import { expect } from "chai";
import { Basket } from "../target/types/basket";

const USD = 1_000_000;
const usd = (n: number) => new BN(Math.round(n * USD));

// Real devnet Pyth PriceUpdateV2 accounts, cloned into the local validator (see Anchor.toml).
const PYTH_SOL = new PublicKey("7UVimffxr9ow1uXYxsr4LHAcV58mLzhmwaeKvJ1pjLiE");
const PYTH_ETH = new PublicKey("42amVS4KgzR9rA28tkVYqVXjq9Qa8dcZQMbH5EYFX6XC");
const FEED_SOL = "ef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d";
const FEED_ETH = "ff61491a931112ddf1bd8147cd1b641375f79f5825126d665480874634fd0ace";

describe("basket", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Basket as Program<Basket>;
  const user = provider.wallet as anchor.Wallet;
  const pid = program.programId;

  const pda = (...seeds: (Buffer | Uint8Array)[]) => PublicKey.findProgramAddressSync(seeds, pid)[0];
  const config = pda(Buffer.from("config"));
  const usdcMint = pda(Buffer.from("usdc"));
  const vault = pda(Buffer.from("vault"));
  const marketPda = (i: number) => pda(Buffer.from("market"), Buffer.from([i]));
  const mockPda = (m: PublicKey) => pda(Buffer.from("mock"), m.toBuffer());
  const basketPda = (owner: PublicKey, id: number) =>
    pda(Buffer.from("basket"), owner.toBuffer(), new BN(id).toArrayLike(Buffer, "le", 8));

  // Markets 0,1 = mock SOL/ETH (price we control). 2,3 = real Pyth SOL/ETH.
  const mSol = marketPda(0);
  const mEth = marketPda(1);
  const oSol = mockPda(mSol);
  const oEth = mockPda(mEth);
  const userUsdc = getAssociatedTokenAddressSync(usdcMint, user.publicKey);
  let keeperUsdc: PublicKey;
  const keeper = Keypair.generate();

  const balance = async (a: PublicKey) => Number((await getAccount(provider.connection, a)).amount) / USD;
  const setPrice = (oracle: PublicKey, p: number) =>
    program.methods.setMockPrice(usd(p)).accountsPartial({ admin: user.publicKey, config, mockOracle: oracle }).rpc();

  const legAccounts = (basket: PublicKey, ma = mSol, oa = oSol, mb = mEth, ob = oEth) => ({
    config, basket, marketA: ma, oracleA: oa, marketB: mb, oracleB: ob, vault,
  });
  const open = (id: number, dir: "long" | "short", a: number, b: number, ma = mSol, oa = oSol, mb = mEth, ob = oEth) =>
    program.methods
      .openBasket(new BN(id), dir === "long" ? { long: {} } : { short: {} }, usd(a), usd(b))
      .accountsPartial({ owner: user.publicKey, ...legAccounts(basketPda(user.publicKey, id), ma, oa, mb, ob), ownerUsdc: userUsdc })
      .rpc();
  const manage = (id: number) => ({ owner: user.publicKey, ...legAccounts(basketPda(user.publicKey, id)), ownerUsdc: userUsdc });
  const keeperAccts = (id: number) => ({
    keeper: keeper.publicKey, ...legAccounts(basketPda(user.publicKey, id)), ownerUsdc: userUsdc, keeperUsdc,
  });
  const fetchBasket = (id: number) => program.account.basket.fetch(basketPda(user.publicKey, id));

  const expectError = async (p: Promise<unknown>, code: string) => {
    try {
      await p;
      expect.fail(`expected ${code}`);
    } catch (e: any) {
      expect(String(e?.error?.errorCode?.code ?? e)).to.contain(code);
    }
  };

  before(async () => {
    await provider.connection.confirmTransaction(
      await provider.connection.requestAirdrop(keeper.publicKey, 1e9), "confirmed");
  });

  it("initializes config, mint and vault", async () => {
    await program.methods
      .initialize({ leverage: 3, mmrBps: 500, liqRewardBps: 100, maxPriceAge: 3600, faucetCap: usd(10_000) })
      .accountsPartial({ admin: user.publicKey, config, usdcMint, vault })
      .rpc();
    const c = await program.account.config.fetch(config);
    expect(c.leverage).to.eq(3);
    expect(c.mmrBps).to.eq(500);
  });

  it("adds mock markets and funds the vault", async () => {
    await program.methods.addMockMarket("SOL", usd(100))
      .accountsPartial({ admin: user.publicKey, config, market: mSol, mockOracle: oSol }).rpc();
    await program.methods.addMockMarket("ETH", usd(2000))
      .accountsPartial({ admin: user.publicKey, config, market: mEth, mockOracle: oEth }).rpc();
    await program.methods.fundVault(usd(1_000_000)).accountsPartial({ admin: user.publicKey, config, usdcMint, vault }).rpc();
    expect(await balance(vault)).to.eq(1_000_000);
  });

  it("faucet mints test USDC and respects the cap", async () => {
    await program.methods.faucet(usd(1000)).accountsPartial({ user: user.publicKey, config, usdcMint, userUsdc }).rpc();
    expect(await balance(userUsdc)).to.eq(1000);
    await expectError(
      program.methods.faucet(usd(10_001)).accountsPartial({ user: user.publicKey, config, usdcMint, userUsdc }).rpc(),
      "FaucetCapExceeded");
    keeperUsdc = (await getOrCreateAssociatedTokenAccount(provider.connection, user.payer, usdcMint, keeper.publicKey)).address;
  });

  it("opens a 3x long basket with $50 + $50", async () => {
    await open(1, "long", 50, 50);
    const b = await fetchBasket(1);
    expect(b.deposit.toNumber()).to.eq(100 * USD);
    expect(b.legs[0].size.toNumber()).to.eq(1_500_000); // $150 / $100 = 1.5 SOL
    expect(b.legs[1].size.toNumber()).to.eq(75_000); // $150 / $2000 = 0.075 ETH
    expect(await balance(userUsdc)).to.eq(900);
  });

  it("profit on one leg protects the other (isolated would be liquidated)", async () => {
    // SOL +40% (+$60), ETH -90% (-$135). Isolated ETH dies at ~-30%.
    await setPrice(oSol, 140);
    await setPrice(oEth, 200);
    // equity = 100 + 60 - 135 = 25 ; maintenance = 5% × (210 + 15) = 11.25 → healthy
    await expectError(program.methods.liquidate().accountsPartial(keeperAccts(1)).signers([keeper]).rpc(), "NotLiquidatable");
  });

  it("closes the basket and pays out the shared equity", async () => {
    await program.methods.closeBasket().accountsPartial(manage(1)).rpc();
    const b = await fetchBasket(1);
    expect(b.status).to.deep.eq({ closed: {} });
    expect(await balance(userUsdc)).to.eq(925); // 900 + 25
    const sol = await program.account.market.fetch(mSol);
    expect(sol.oiLong.toNumber()).to.eq(0);
  });

  it("leg take-profit fires via keeper; realized profit stays in the basket", async () => {
    await setPrice(oSol, 100);
    await setPrice(oEth, 2000);
    await open(2, "long", 50, 50);
    await program.methods.setTpSl(0, usd(110), usd(0)).accountsPartial(manage(2)).rpc();
    await expectError(program.methods.setTpSl(0, usd(90), usd(0)).accountsPartial(manage(2)).rpc(), "InvalidTrigger");
    await expectError(program.methods.executeTrigger().accountsPartial(keeperAccts(2)).signers([keeper]).rpc(), "TriggerNotHit");

    await setPrice(oSol, 115);
    await program.methods.executeTrigger().accountsPartial(keeperAccts(2)).signers([keeper]).rpc();
    const b = await fetchBasket(2);
    expect(b.legs[0].isOpen).to.eq(false);
    expect(b.legs[1].isOpen).to.eq(true);
    expect(b.collateral.toNumber()).to.eq(122.5 * USD); // 100 + 1.5 × $15
    expect(b.status).to.deep.eq({ open: {} });
  });

  it("partial close, then closing the last leg settles the basket", async () => {
    await setPrice(oEth, 2200); // ETH +10% → +$15 on full leg
    await program.methods.partialClose(1, 5000).accountsPartial(manage(2)).rpc();
    let b = await fetchBasket(2);
    expect(b.legs[1].size.toNumber()).to.eq(37_500);
    expect(b.collateral.toNumber()).to.eq(130 * USD); // 122.5 + 7.5
    await program.methods.partialClose(1, 10_000).accountsPartial(manage(2)).rpc();
    b = await fetchBasket(2);
    expect(b.status).to.deep.eq({ closed: {} });
    expect(await balance(userUsdc)).to.eq(925 - 100 + 137.5);
  });

  it("basket take-profit on total PnL closes everything", async () => {
    await setPrice(oSol, 100);
    await setPrice(oEth, 2000);
    await open(3, "short", 30, 70);
    await program.methods.setTpSl(255, usd(20), usd(0)).accountsPartial(manage(3)).rpc();
    await setPrice(oEth, 1800); // short ETH: 0.105 × $200 = +$21
    const before = await balance(userUsdc);
    await program.methods.executeTrigger().accountsPartial(keeperAccts(3)).signers([keeper]).rpc();
    expect((await fetchBasket(3)).status).to.deep.eq({ closed: {} });
    expect(await balance(userUsdc)).to.be.closeTo(before + 121, 1e-6);
  });

  it("liquidates when both legs crash, and pays the keeper", async () => {
    await setPrice(oSol, 100);
    await setPrice(oEth, 2000);
    await open(4, "long", 50, 50);
    await setPrice(oSol, 70);
    await setPrice(oEth, 1400); // both -30%: equity 100 - 90 = 10 < 5% × 210 = 10.5
    await expectError(program.methods.partialClose(0, 5000).accountsPartial(manage(4)).rpc(), "BelowMaintenance");
    await program.methods.liquidate().accountsPartial(keeperAccts(4)).signers([keeper]).rpc();
    expect((await fetchBasket(4)).status).to.deep.eq({ liquidated: {} });
    expect(await balance(keeperUsdc)).to.eq(2.1); // 1% × $210 notional
  });

  it("reads real Pyth prices (devnet SOL/ETH accounts)", async () => {
    const pSol = marketPda(2);
    const pEth = marketPda(3);
    await program.methods.addPythMarket("SOL", Array.from(Buffer.from(FEED_SOL, "hex")))
      .accountsPartial({ admin: user.publicKey, config, market: pSol, priceUpdate: PYTH_SOL }).rpc();
    await program.methods.addPythMarket("ETH", Array.from(Buffer.from(FEED_ETH, "hex")))
      .accountsPartial({ admin: user.publicKey, config, market: pEth, priceUpdate: PYTH_ETH }).rpc();
    // Wrong feed id is rejected on read.
    await program.methods.addPythMarket("BAD", Array.from(Buffer.from(FEED_ETH, "hex")))
      .accountsPartial({ admin: user.publicKey, config, market: marketPda(4), priceUpdate: PYTH_SOL }).rpc();
    await expectError(open(6, "long", 10, 10, marketPda(4), PYTH_SOL, pEth, PYTH_ETH), "OracleMismatch");

    await open(5, "long", 50, 50, pSol, PYTH_SOL, pEth, PYTH_ETH);
    const b = await fetchBasket(5);
    const solPx = b.legs[0].entryPrice.toNumber() / USD;
    const ethPx = b.legs[1].entryPrice.toNumber() / USD;
    console.log(`      Pyth entry prices: SOL $${solPx}, ETH $${ethPx}`);
    expect(solPx).to.be.greaterThan(1);
    expect(ethPx).to.be.greaterThan(solPx);
  });
});
