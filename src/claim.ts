import "dotenv/config";
import { DynamicFeeSharingClient } from "@meteora-ag/dynamic-fee-sharing-sdk";
import { Connection, Keypair, PublicKey, sendAndConfirmTransaction } from "@solana/web3.js";
import bs58 from "bs58";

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
  const { VAULT_ADDRESS, PRIVATE_KEY, RPC_URL } = process.env;

  if (!VAULT_ADDRESS) {
    throw new Error("VAULT_ADDRESS is not set in .env");
  }
  if (!PRIVATE_KEY) {
    throw new Error("PRIVATE_KEY is not set in .env");
  }

  const rpcUrl = RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpcUrl, "confirmed");

  const keypair = loadKeypair(PRIVATE_KEY);
  const feeVault = new PublicKey(VAULT_ADDRESS);

  console.log(`Wallet : ${keypair.publicKey.toBase58()}`);
  console.log(`Vault  : ${feeVault.toBase58()}`);
  console.log(`RPC    : ${rpcUrl}`);
  console.log("Building claim transaction…");

  const client = new DynamicFeeSharingClient(connection, "confirmed");

  const claimTx = await client.claimUserFee({
    feeVault,
    user: keypair.publicKey,
    payer: keypair.publicKey,
  });

  console.log("Sending transaction…");
  const signature = await sendAndConfirmTransaction(connection, claimTx, [keypair], {
    commitment: "confirmed",
  });

  console.log(`Success! Signature: ${signature}`);
  console.log(`Explorer: https://solscan.io/tx/${signature}`);
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
