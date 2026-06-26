// Deploys the SoulRankAIScorer GenLayer Intelligent Contract.
//
// Usage:
//   1. Put your funded testnet signer in .env.local:
//        GENLAYER_PRIVATE_KEY=0x...
//        GENLAYER_CHAIN=studionet        # optional (default studionet)
//   2. Run:  npm run deploy:genlayer
//   3. Copy the printed address into .env.local as GENLAYER_CONTRACT_ADDRESS=0x...
//
// This sends a real deploy transaction and waits for consensus.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createAccount, createClient } from "genlayer-js";
import { studionet, testnetBradbury, testnetAsimov, localnet } from "genlayer-js/chains";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

const CHAINS = { studionet, bradbury: testnetBradbury, asimov: testnetAsimov, localnet };
const EXPLORERS = {
  studionet: "https://explorer-studio.genlayer.com",
  bradbury: "https://explorer-bradbury.genlayer.com",
  asimov: "https://explorer-asimov.genlayer.com",
  localnet: "http://localhost:8080"
};

// --- minimal .env loader (no dotenv dependency) ---
function loadEnvFile(name) {
  const path = resolve(ROOT, name);
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

function extractAddress(receipt) {
  const candidates = [
    receipt?.data?.contract_address,
    receipt?.data?.contractAddress,
    receipt?.contractAddress,
    receipt?.to_address,
    receipt?.recipient
  ];
  for (const c of candidates) {
    if (typeof c === "string" && /^0x[0-9a-fA-F]{40}$/.test(c) && c !== "0x".padEnd(42, "0")) {
      return c;
    }
  }
  return null;
}

async function main() {
  const privateKey = (process.env.GENLAYER_PRIVATE_KEY ?? "").trim();
  const chainName = (process.env.GENLAYER_CHAIN ?? "studionet").trim();
  const chain = CHAINS[chainName];

  if (!privateKey || !privateKey.startsWith("0x")) {
    console.error("✖ GENLAYER_PRIVATE_KEY is missing or not 0x-prefixed. Add it to .env.local.");
    process.exit(1);
  }
  if (!chain) {
    console.error(`✖ Unknown GENLAYER_CHAIN "${chainName}". Use studionet | bradbury | asimov | localnet.`);
    process.exit(1);
  }

  const contractPath = resolve(ROOT, "contracts/genlayer/soulrank_ai_scorer.py");
  const code = readFileSync(contractPath, "utf8");

  const account = createAccount(privateKey);
  const client = createClient({ chain, account });

  console.log(`→ Deploying SoulRankAIScorer to ${chainName} as ${account.address} ...`);
  const txHash = await client.deployContract({ code, args: [] });
  console.log(`  deploy tx: ${txHash}`);
  console.log("  waiting for consensus (this can take a minute)...");

  const receipt = await client.waitForTransactionReceipt({
    hash: txHash,
    status: "ACCEPTED",
    interval: 5000,
    retries: 200
  });

  const address = extractAddress(receipt);
  if (!address) {
    console.error("✖ Could not determine deployed address from receipt. Raw receipt:");
    console.error(JSON.stringify(receipt, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
    process.exit(1);
  }

  const explorer = EXPLORERS[chainName] ?? chain.blockExplorers?.default?.url;
  console.log("\n✓ Deployed SoulRankAIScorer");
  console.log(`  address : ${address}`);
  if (explorer) console.log(`  tx      : ${explorer}/tx/${txHash}`);
  if (explorer) console.log(`  contract: ${explorer}/contracts/${address}`);
  console.log("\nAdd this to .env.local:");
  console.log(`  GENLAYER_CONTRACT_ADDRESS=${address}`);
  console.log(`  GENLAYER_CHAIN=${chainName}`);
}

main().catch((err) => {
  console.error("✖ Deployment failed:", err?.message ?? err);
  process.exit(1);
});
