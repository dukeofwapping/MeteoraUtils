import "dotenv/config";
import AlphaVault from "@meteora-ag/alpha-vault";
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
  const { ALPHAVAULT_ADDRESS, PRIVATE_KEY, RPC_URL } = process.env;

  if (!ALPHAVAULT_ADDRESS) {
    throw new Error("ALPHAVAULT_ADDRESS is not set in .env");
  }
  if (!PRIVATE_KEY) {
    throw new Error("PRIVATE_KEY is not set in .env");
  }

  const rpcUrl = RPC_URL ?? "https://api.mainnet-beta.solana.com";
  const connection = new Connection(rpcUrl, "confirmed");

  const keypair = loadKeypair(PRIVATE_KEY);
  const vaultAddress = new PublicKey(ALPHAVAULT_ADDRESS);

  console.log(`Wallet       : ${keypair.publicKey.toBase58()}`);
  console.log(`AlphaVault   : ${vaultAddress.toBase58()}`);
  console.log(`RPC          : ${rpcUrl}`);
  console.log("Loading vault…");

  const alphaVault = await AlphaVault.create(connection, vaultAddress);

  console.log("Cranking vault (fillVault)…");

  let txCount = 0;

  // fillVault may return null/undefined when the vault has nothing to fill.
  // For DLMM pools it may require multiple transactions; for DAMM/DAMM V2 a single one suffices.
  let tx = await alphaVault.fillVault(keypair.publicKey);

  while (tx != null) {
    txCount++;
    console.log(`Sending transaction ${txCount}…`);
    const signature = await sendAndConfirmTransaction(connection, tx, [keypair], {
      commitment: "confirmed",
    });
    console.log(`  Signature : ${signature}`);
    console.log(`  Explorer  : https://solscan.io/tx/${signature}`);

    await alphaVault.refreshState();
    tx = await alphaVault.fillVault(keypair.publicKey);
  }

  if (txCount === 0) {
    console.log("Vault is already fully filled — nothing to do.");
  } else {
    console.log(`Done! Sent ${txCount} transaction(s).`);
  }
}

main().catch((err) => {
  console.error("Error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
