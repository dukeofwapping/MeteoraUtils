import "dotenv/config";
import {
  Connection,
  Keypair,
  PublicKey,
  sendAndConfirmTransaction,
} from "@solana/web3.js";
import { getAssociatedTokenAddress, NATIVE_MINT, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import BN from "bn.js";
import bs58 from "bs58";
import * as cpAmmSdk from "@meteora-ag/cp-amm-sdk";
import { DynamicFeeSharingClient } from "@meteora-ag/dynamic-fee-sharing-sdk";

function loadKeypair(privateKey: string): Keypair {
  const trimmed = privateKey.trim();

  // JSON byte array format: [1,2,3,...]
  if (trimmed.startsWith("[")) {
    const bytes = JSON.parse(trimmed) as number[];
    return Keypair.fromSecretKey(Uint8Array.from(bytes));
  }

  // Base58 encoded secret key
  return Keypair.fromSecretKey(bs58.decode(trimmed));
}

async function main() {
  const {
    DAMM_V2_POOL_ADDRESS,
    DAMM_V2_POSITION_ADDRESS,
    DAMM_V2_POSITION_NFT_MINT,
    FEE_VAULT_ADDRESS,
    POSITION_OWNER_PRIVATE_KEY,
    RPC_URL,
  } = process.env;

  if (!DAMM_V2_POOL_ADDRESS) {
    throw new Error("DAMM_V2_POOL_ADDRESS is not set in .env");
  }
  if (!DAMM_V2_POSITION_ADDRESS) {
    throw new Error("DAMM_V2_POSITION_ADDRESS is not set in .env");
  }
  if (!DAMM_V2_POSITION_NFT_MINT) {
    throw new Error("DAMM_V2_POSITION_NFT_MINT is not set in .env");
  }
  if (!FEE_VAULT_ADDRESS) {
    throw new Error("FEE_VAULT_ADDRESS is not set in .env");
  }
  if (!POSITION_OWNER_PRIVATE_KEY) {
    throw new Error("POSITION_OWNER_PRIVATE_KEY is not set in .env");
  }

  const rpcUrl = RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpcUrl, "confirmed");

  const owner = loadKeypair(POSITION_OWNER_PRIVATE_KEY);

  const pool = new PublicKey(DAMM_V2_POOL_ADDRESS);
  const position = new PublicKey(DAMM_V2_POSITION_ADDRESS);
  const positionNftMint = new PublicKey(DAMM_V2_POSITION_NFT_MINT);
  const feeVault = new PublicKey(FEE_VAULT_ADDRESS);

  console.log("--- Claim Fees from DAMM V2 Position ---");
  console.log(`Pool          : ${pool.toBase58()}`);
  console.log(`Position      : ${position.toBase58()}`);
  console.log(`Position NFT  : ${positionNftMint.toBase58()}`);
  console.log(`Owner         : ${owner.publicKey.toBase58()}`);
  console.log(`RPC           : ${rpcUrl}`);

  const cpAmm = new cpAmmSdk.CpAmm(connection);
  const dfsClient = new DynamicFeeSharingClient(connection, "confirmed");

  // Fetch pool state to resolve token mints, vaults, and programs
  const poolState = await cpAmm.fetchPoolState(pool);
  const positionNftAccount = cpAmmSdk.derivePositionNftAccount(positionNftMint);

  const tokenAMint = poolState.tokenAMint;
  const tokenBMint = poolState.tokenBMint;
  const tokenAVault = poolState.tokenAVault;
  const tokenBVault = poolState.tokenBVault;
  const tokenAProgram = (poolState as any).tokenAProgram ?? TOKEN_PROGRAM_ID;
  const tokenBProgram = (poolState as any).tokenBProgram ?? TOKEN_PROGRAM_ID;

  // Snapshot SOL balance before claim to detect any native token delta
  const balanceBefore = await connection.getBalance(owner.publicKey);

  console.log("\nBuilding claim transaction…");
  const claimTx = await cpAmm.claimPositionFee({
    owner: owner.publicKey,
    position,
    pool,
    positionNftAccount,
    tokenAMint,
    tokenBMint,
    tokenAVault,
    tokenBVault,
    tokenAProgram,
    tokenBProgram,
    feePayer: owner.publicKey,
  });

  console.log("Sending claim transaction…");
  const claimSig = await sendAndConfirmTransaction(connection, claimTx, [owner], {
    commitment: "confirmed",
  });
  console.log(`Claim success! Signature: ${claimSig}`);
  console.log(`Explorer: https://solscan.io/tx/${claimSig}`);

  // --- Fund Fee Vault ---
  console.log("\n--- Fund Fee Vault ---");
  console.log(`Fee Vault : ${feeVault.toBase58()}`);

  const feeVaultState = await dfsClient.getFeeVault(feeVault);
  const feeVaultMint = feeVaultState.tokenMint;
  const isNative = feeVaultMint.equals(NATIVE_MINT);

  // Determine how much was received: SOL delta for native mints, full ATA
  // balance for SPL tokens (assumes the ATA holds only the just-claimed fees)
  let fundAmount: BN;
  if (isNative) {
    const balanceAfter = await connection.getBalance(owner.publicKey);
    const delta = balanceAfter > balanceBefore ? balanceAfter - balanceBefore : 0;
    fundAmount = new BN(delta.toString());
  } else {
    const ata = await getAssociatedTokenAddress(feeVaultMint, owner.publicKey);
    const tokenBalance = await connection.getTokenAccountBalance(ata);
    fundAmount = new BN(tokenBalance.value.amount);
  }

  if (fundAmount.lten(0)) {
    console.log("No funds available to transfer to fee vault. Exiting.");
    return;
  }

  console.log(`Funding fee vault with ${fundAmount.toString()} base units…`);
  const fundTx = await dfsClient.fundFeeVault({
    fundAmount,
    funder: owner.publicKey,
    feeVault,
    feeVaultState,
  });

  const fundSig = await sendAndConfirmTransaction(connection, fundTx, [owner], {
    commitment: "confirmed",
  });
  console.log(`Fund success! Signature: ${fundSig}`);
  console.log(`Explorer: https://solscan.io/tx/${fundSig}`);
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
