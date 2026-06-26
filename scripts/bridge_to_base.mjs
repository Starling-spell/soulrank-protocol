// Bridges a GenLayer-estimated reputation score onto Base as a soulbound NFT.
//
// Flow:
//   GenLayer SoulRankAIScorer.get_attestation(wallet)   (read consensus result)
//        -> SoulRankPassport.attest(wallet, attestation) (mint/refresh SBT on Base)
//
// The wallet must already have been scored on GenLayer (the app's "Analyze /
// Refresh" runs score_wallet, which is the estimate transaction). This relay
// then pushes the latest committed result to Base.
//
// Usage:
//   node scripts/bridge_to_base.mjs 0xWallet [--uri ipfs://...] [--genlayer-tx 0x...]
//
// Required env (.env.local):
//   GENLAYER_PRIVATE_KEY, GENLAYER_CONTRACT_ADDRESS, GENLAYER_CHAIN
//   BASE_RPC_URL                 (e.g. https://sepolia.base.org)
//   BASE_PRIVATE_KEY             (attestor key, funded with Base ETH)
//   BASE_PASSPORT_ADDRESS        (deployed SoulRankPassport address)
// Optional env:
//   APP_BASE_URL                 (default http://localhost:3000) for tokenURI

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createAccount, createClient } from "genlayer-js";
import { studionet, testnetBradbury, testnetAsimov, localnet } from "genlayer-js/chains";
import { createWalletClient, createPublicClient, http, defineChain, encodeFunctionData } from "viem";
import { privateKeyToAccount } from "viem/accounts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const GL_CHAINS = { studionet, bradbury: testnetBradbury, asimov: testnetAsimov, localnet };
const ZERO32 = "0x" + "0".repeat(64);
const RISK = { Low: 0, Medium: 1, High: 2 };

function loadEnvFile(name) {
  const path = resolve(ROOT, name);
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq === -1) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (!(k in process.env)) process.env[k] = v;
  }
}
loadEnvFile(".env.local");
loadEnvFile(".env");

function arg(flag) {
  const i = process.argv.indexOf(flag);
  return i !== -1 ? process.argv[i + 1] : undefined;
}

function asBytes32(hex, fallback = ZERO32) {
  if (typeof hex !== "string") return fallback;
  const h = hex.startsWith("0x") ? hex : `0x${hex}`;
  return /^0x[0-9a-fA-F]{64}$/.test(h) ? h : fallback;
}

// Minimal ABI for SoulRankPassport.attest((uint16,uint8,string,uint16,bytes32,bytes32,bytes32,string))
const PASSPORT_ABI = [
  {
    type: "function",
    name: "attest",
    stateMutability: "nonpayable",
    inputs: [
      { name: "wallet", type: "address" },
      {
        name: "a",
        type: "tuple",
        components: [
          { name: "score", type: "uint16" },
          { name: "risk", type: "uint8" },
          { name: "tier", type: "string" },
          { name: "confidenceBps", type: "uint16" },
          { name: "evidenceHash", type: "bytes32" },
          { name: "decisionHash", type: "bytes32" },
          { name: "genLayerTx", type: "bytes32" },
          { name: "tokenURI", type: "string" }
        ]
      }
    ],
    outputs: [{ name: "tokenId", type: "uint256" }]
  }
];

async function main() {
  const wallet = (process.argv[2] || "").trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    console.error("✖ Pass a wallet:  node scripts/bridge_to_base.mjs 0xWallet");
    process.exit(1);
  }

  const glKey = (process.env.GENLAYER_PRIVATE_KEY ?? "").trim();
  const glAddr = (process.env.GENLAYER_CONTRACT_ADDRESS ?? "").trim();
  const glChain = GL_CHAINS[(process.env.GENLAYER_CHAIN ?? "studionet").trim()] ?? studionet;
  const baseRpc = (process.env.BASE_RPC_URL ?? "https://sepolia.base.org").trim();
  const baseKey = (process.env.BASE_PRIVATE_KEY ?? "").trim();
  const passport = (process.env.BASE_PASSPORT_ADDRESS ?? "").trim();
  const appUrl = (process.env.APP_BASE_URL ?? "http://localhost:3000").trim();

  if (!glKey || !glAddr) {
    console.error("✖ Set GENLAYER_PRIVATE_KEY and GENLAYER_CONTRACT_ADDRESS in .env.local.");
    process.exit(1);
  }
  if (!baseKey || !passport) {
    console.error("✖ Set BASE_PRIVATE_KEY and BASE_PASSPORT_ADDRESS in .env.local.");
    process.exit(1);
  }

  // 1) Read the committed GenLayer consensus attestation.
  console.log(`→ Reading GenLayer attestation for ${wallet} ...`);
  const glClient = createClient({ chain: glChain, account: createAccount(glKey) });
  const att = await glClient.readContract({
    address: glAddr,
    functionName: "get_attestation",
    args: [wallet]
  });
  // get_attestation returns a JSON string (schema-safe). Parse it.
  const a = typeof att === "string" ? JSON.parse(att) : att instanceof Map ? Object.fromEntries(att) : att;
  console.log(`  score=${a.score} tier=${a.tier} risk=${a.sybil_risk} confidenceBps=${a.confidence_bps}`);

  const attestation = {
    score: Number(a.score),
    risk: RISK[String(a.sybil_risk)] ?? 1,
    tier: String(a.tier),
    confidenceBps: Number(a.confidence_bps),
    evidenceHash: asBytes32(a.evidence_hash),
    decisionHash: asBytes32(a.decision_hash),
    genLayerTx: asBytes32(arg("--genlayer-tx"), asBytes32(a.decision_hash)),
    tokenURI: arg("--uri") ?? `${appUrl}/api/metadata/${wallet}`
  };

  // 2) Mint / refresh the soulbound passport on Base.
  const baseChain = defineChain({
    id: Number(process.env.BASE_CHAIN_ID ?? 84532),
    name: process.env.BASE_CHAIN_NAME ?? "Base Sepolia",
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [baseRpc] } }
  });
  const account = privateKeyToAccount(baseKey.startsWith("0x") ? baseKey : `0x${baseKey}`);
  const walletClient = createWalletClient({ account, chain: baseChain, transport: http(baseRpc) });
  const publicClient = createPublicClient({ chain: baseChain, transport: http(baseRpc) });

  console.log(`→ Submitting attest() to SoulRankPassport ${passport} on ${baseChain.name} ...`);
  const data = encodeFunctionData({ abi: PASSPORT_ABI, functionName: "attest", args: [wallet, attestation] });
  const hash = await walletClient.sendTransaction({ to: passport, data });
  console.log(`  base tx: ${hash}`);
  const receipt = await publicClient.waitForTransactionReceipt({ hash });

  console.log(`\n✓ Soulbound passport ${receipt.status === "success" ? "minted/refreshed" : "tx reverted"} on Base`);
  console.log(`  wallet : ${wallet}`);
  console.log(`  score  : ${attestation.score} (${attestation.tier}, ${a.sybil_risk} risk)`);
  console.log(`  tokenURI: ${attestation.tokenURI}`);
}

main().catch((err) => {
  console.error("✖ Bridge failed:", err?.shortMessage ?? err?.message ?? err);
  process.exit(1);
});
