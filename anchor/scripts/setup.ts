/**
 * One-time protocol setup. Safe to re-run: skips anything that already exists.
 *   1. initialize config + test USDC mint + vault
 *   2. add markets (Pyth SOL/ETH/BTC + admin-priced demo and Coinbase-mirrored markets)
 *   3. seed the vault with house liquidity
 *   4. write web/src/lib/basket/deployment.json for the frontend
 *
 * Run: yarn setup            (devnet)
 *      RPC_URL=http://127.0.0.1:8899 MAX_PRICE_AGE=86400 yarn setup   (local validator)
 */
import { BN } from "@coral-xyz/anchor";
import { getAccount } from "@solana/spl-token";
import { addMarket, loadProgram, MARKETS, pdas, RPC_URL, USD, writeDeployment } from "./common";

const VAULT_TARGET = 10_000_000; // $10M of test USDC house liquidity

async function main() {
  const { program, wallet, connection } = loadProgram();
  const p = pdas(program.programId);
  console.log(`RPC ${RPC_URL}\nprogram ${program.programId.toBase58()}\nadmin ${wallet.publicKey.toBase58()}`);

  // 1. config
  if (!(await connection.getAccountInfo(p.config))) {
    await program.methods
      .initialize({ leverage: 3, mmrBps: 500, liqRewardBps: 100, maxPriceAge: 300, faucetCap: new BN(10_000 * USD) })
      .accountsPartial({ admin: wallet.publicKey, config: p.config, usdcMint: p.usdcMint, vault: p.vault })
      .rpc();
    console.log("✓ initialized config, USDC mint, vault");
  } else {
    console.log("· config exists");
  }

  // Price age limit: 300s on devnet (Pyth's devnet feeds can go 1-2 min between
  // updates). Local validators with cloned (frozen) Pyth accounts need a larger
  // value, e.g. MAX_PRICE_AGE=86400.
  let config = await program.account.config.fetch(p.config);
  const maxPriceAge = Number(process.env.MAX_PRICE_AGE ?? 300);
  if (config.maxPriceAge !== maxPriceAge) {
    await program.methods
      .updateConfig({
        leverage: config.leverage,
        mmrBps: config.mmrBps,
        liqRewardBps: config.liqRewardBps,
        maxPriceAge,
        faucetCap: config.faucetCap,
      })
      .accountsPartial({ admin: wallet.publicKey, config: p.config })
      .rpc();
    console.log(`✓ max price age → ${maxPriceAge}s`);
  }

  // 2. markets
  config = await program.account.config.fetch(p.config);
  for (let i = config.marketCount; i < MARKETS.length; i++) {
    const m = MARKETS[i];
    await addMarket(program, wallet.publicKey, i, m);
    console.log(`✓ market ${i} ${m.symbol} (${m.kind})`);
  }

  // 3. vault liquidity
  const vaultBal = Number((await getAccount(connection, p.vault)).amount) / USD;
  if (vaultBal < VAULT_TARGET) {
    await program.methods
      .fundVault(new BN((VAULT_TARGET - vaultBal) * USD))
      .accountsPartial({ admin: wallet.publicKey, config: p.config, usdcMint: p.usdcMint, vault: p.vault })
      .rpc();
    console.log(`✓ vault funded to $${VAULT_TARGET.toLocaleString()}`);
  } else {
    console.log(`· vault has $${vaultBal.toLocaleString()}`);
  }

  // 4. deployment.json for the frontend
  const path = await writeDeployment(program);
  console.log(`✓ wrote ${path}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
