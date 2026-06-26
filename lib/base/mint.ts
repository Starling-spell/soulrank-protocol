import {
  createWalletClient,
  createPublicClient,
  http,
  defineChain,
  encodeFunctionData,
  keccak256,
  stringToBytes,
  type Address,
  type Hex
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import type { ScoreResult } from "../types";

const ZERO32 = ("0x" + "0".repeat(64)) as Hex;
const RISK: Record<string, number> = { Low: 0, Medium: 1, High: 2 };

export interface BaseMintConfig {
  enabled: boolean;
  chainId: number;
  chainName: string;
  rpcUrl: string;
  explorer: string;
  passport: Address | "";
  privateKey: Hex | "";
  appBaseUrl: string;
}

const KNOWN: Record<number, { name: string; explorer: string; rpc: string }> = {
  8453: { name: "Base", explorer: "https://basescan.org", rpc: "https://mainnet.base.org" },
  84532: { name: "Base Sepolia", explorer: "https://sepolia.basescan.org", rpc: "https://sepolia.base.org" }
};

export function getBaseMintConfig(): BaseMintConfig {
  const chainId = Number(process.env.BASE_CHAIN_ID ?? 8453);
  const known = KNOWN[chainId] ?? KNOWN[8453];
  const passport = (process.env.BASE_PASSPORT_ADDRESS ?? "").trim() as Address | "";
  const privateKey = (process.env.BASE_PRIVATE_KEY ?? "").trim() as Hex | "";
  return {
    enabled: /^0x[0-9a-fA-F]{40}$/.test(passport) && /^0x[0-9a-fA-F]{64}$/.test(privateKey),
    chainId,
    chainName: (process.env.BASE_CHAIN_NAME ?? known.name).trim(),
    rpcUrl: (process.env.BASE_RPC_URL ?? known.rpc).trim(),
    explorer: known.explorer,
    passport,
    privateKey,
    appBaseUrl: (process.env.APP_BASE_URL ?? "http://localhost:3000").trim()
  };
}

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
] as const;

/** Accept an existing 0x..32-byte hash, else derive one deterministically. */
function toBytes32(value: string | undefined): Hex {
  if (!value) return ZERO32;
  if (/^0x[0-9a-fA-F]{64}$/.test(value)) return value as Hex;
  return keccak256(stringToBytes(value));
}

export interface BaseMintResult {
  txHash: string;
  explorerUrl: string;
  chainName: string;
  tokenURI: string;
}

/**
 * Mints / refreshes the soulbound SoulRankPassport on Base for `score.wallet`,
 * carrying the GenLayer-consensus score and the dynamic avatar tokenURI.
 * The signer is the contract's attestor (BASE_PRIVATE_KEY).
 */
export async function mintPassportOnBase(score: ScoreResult): Promise<BaseMintResult> {
  const cfg = getBaseMintConfig();
  if (!cfg.enabled) {
    throw new Error(
      "Base minting not configured. Set BASE_PASSPORT_ADDRESS and BASE_PRIVATE_KEY (and BASE_CHAIN_ID=8453 for mainnet) in .env.local."
    );
  }

  const chain = defineChain({
    id: cfg.chainId,
    name: cfg.chainName,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [cfg.rpcUrl] } }
  });
  const account = privateKeyToAccount(cfg.privateKey as Hex);
  const walletClient = createWalletClient({ account, chain, transport: http(cfg.rpcUrl) });
  const publicClient = createPublicClient({ chain, transport: http(cfg.rpcUrl) });

  const tokenURI = `${cfg.appBaseUrl}/api/metadata/${score.wallet}`;
  const attestation = {
    score: Math.max(0, Math.min(1000, Math.round(score.score))),
    risk: RISK[score.sybilRisk] ?? 1,
    tier: score.tier,
    confidenceBps: Math.max(0, Math.min(10000, Math.round(score.confidence * 10000))),
    evidenceHash: toBytes32(score.evidenceHash),
    decisionHash: toBytes32(score.decision.decision_hash),
    genLayerTx: toBytes32(score.decision.tx_hash ?? score.genLayerTxHash),
    tokenURI
  } as const;

  const data = encodeFunctionData({ abi: PASSPORT_ABI, functionName: "attest", args: [score.wallet as Address, attestation] });
  const txHash = await walletClient.sendTransaction({ to: cfg.passport as Address, data });
  await publicClient.waitForTransactionReceipt({ hash: txHash });

  return {
    txHash,
    explorerUrl: `${cfg.explorer}/tx/${txHash}`,
    chainName: cfg.chainName,
    tokenURI
  };
}
