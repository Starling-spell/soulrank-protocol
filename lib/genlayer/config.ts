import { studionet, testnetBradbury, testnetAsimov, localnet } from "genlayer-js/chains";

export type GenLayerChainName = "studionet" | "bradbury" | "asimov" | "localnet";

const CHAINS = {
  studionet,
  bradbury: testnetBradbury,
  asimov: testnetAsimov,
  localnet
} as const;

export interface GenLayerServerConfig {
  /** Whether on-chain scoring is configured (contract + key present). */
  enabled: boolean;
  chainName: GenLayerChainName;
  chain: (typeof CHAINS)[keyof typeof CHAINS];
  /** Deployed SoulRankAIScorer contract address. */
  contractAddress: `0x${string}` | "";
  /** Server signer private key (never sent to the client). */
  privateKey: `0x${string}` | "";
  /** Block the app from falling back to local simulation. */
  requireOnchain: boolean;
  /** Consensus wait tuning. */
  waitStatus: "ACCEPTED" | "FINALIZED";
  waitIntervalMs: number;
  waitRetries: number;
  /** Block explorer base URL for this network. */
  explorerUrl: string;
}

function asChainName(value: string | undefined): GenLayerChainName {
  if (value === "bradbury" || value === "asimov" || value === "localnet" || value === "studionet") {
    return value;
  }
  return "studionet";
}

/** Canonical explorer per network (overrides the SDK's default). */
export const GENLAYER_EXPLORERS: Record<GenLayerChainName, string> = {
  studionet: "https://explorer-studio.genlayer.com",
  bradbury: "https://explorer-bradbury.genlayer.com",
  asimov: "https://explorer-asimov.genlayer.com",
  localnet: "http://localhost:8080"
};

/**
 * Reads GenLayer settings from server env. Safe to call on the server only.
 *
 * Required for live on-chain scoring:
 *   GENLAYER_PRIVATE_KEY     – funded testnet signer (0x-prefixed)
 *   GENLAYER_CONTRACT_ADDRESS – deployed SoulRankAIScorer address (0x-prefixed)
 * Optional:
 *   GENLAYER_CHAIN           – studionet (default) | bradbury | asimov | localnet
 *   GENLAYER_REQUIRE_ONCHAIN – "true" to forbid local simulation fallback
 *   GENLAYER_WAIT_STATUS     – ACCEPTED (default) | FINALIZED
 */
export function getGenLayerConfig(): GenLayerServerConfig {
  const privateKey = (process.env.GENLAYER_PRIVATE_KEY ?? "").trim() as `0x${string}` | "";
  const contractAddress = (process.env.GENLAYER_CONTRACT_ADDRESS ?? "").trim() as `0x${string}` | "";
  const chainName = asChainName(process.env.GENLAYER_CHAIN?.trim());

  return {
    enabled: Boolean(privateKey) && Boolean(contractAddress),
    chainName,
    chain: CHAINS[chainName],
    contractAddress,
    privateKey,
    requireOnchain: (process.env.GENLAYER_REQUIRE_ONCHAIN ?? "").trim().toLowerCase() === "true",
    waitStatus: (process.env.GENLAYER_WAIT_STATUS ?? "ACCEPTED").trim().toUpperCase() === "FINALIZED"
      ? "FINALIZED"
      : "ACCEPTED",
    waitIntervalMs: Number(process.env.GENLAYER_WAIT_INTERVAL_MS ?? 5000),
    waitRetries: Number(process.env.GENLAYER_WAIT_RETRIES ?? 200),
    explorerUrl: GENLAYER_EXPLORERS[chainName]
  };
}

export class GenLayerNotConfiguredError extends Error {
  constructor() {
    super(
      "GenLayer on-chain scoring is not configured. Set GENLAYER_PRIVATE_KEY and " +
        "GENLAYER_CONTRACT_ADDRESS in .env.local (deploy the contract first with " +
        "`npm run deploy:genlayer`)."
    );
    this.name = "GenLayerNotConfiguredError";
  }
}
