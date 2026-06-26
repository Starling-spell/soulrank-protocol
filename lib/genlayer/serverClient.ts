import { createAccount, createClient } from "genlayer-js";
import type { Address } from "genlayer-js/types";
import { getGenLayerConfig, GenLayerNotConfiguredError, type GenLayerServerConfig } from "./config";
import { canonicalEvidenceJson } from "./evidence";
import type { GenLayerDecision, WalletEvidence } from "../types";

/** Raw JSON the SoulRankAIScorer contract returns from score_wallet / get_score. */
interface ContractDecision {
  approved: boolean;
  wallet: string;
  final_score: number;
  tier: GenLayerDecision["tier"];
  sybil_risk: GenLayerDecision["sybil_risk"];
  confidence: number;
  reasoning_summary: string;
  badges: string[];
  flags: string[];
  metadata_update_allowed: boolean;
  decision_hash: string;
  evidence_hash?: string;
  rubric_version?: string;
  scored_at?: number;
}

export interface OnChainScoreResult {
  decision: GenLayerDecision;
  txHash: string;
  network: string;
  explorerUrl?: string;
}

function buildClient(config: GenLayerServerConfig) {
  if (!config.enabled) {
    throw new GenLayerNotConfiguredError();
  }
  const account = createAccount(config.privateKey as `0x${string}`);
  const client = createClient({ chain: config.chain, account });
  return { client, account };
}

function toDecision(raw: ContractDecision, txHash: string, network: string): GenLayerDecision {
  return {
    approved: Boolean(raw.approved),
    wallet: raw.wallet,
    final_score: Math.round(Number(raw.final_score)),
    tier: raw.tier,
    sybil_risk: raw.sybil_risk,
    confidence: Number(raw.confidence),
    reasoning_summary: String(raw.reasoning_summary ?? ""),
    badges: Array.isArray(raw.badges) ? raw.badges.map(String) : [],
    flags: Array.isArray(raw.flags) ? raw.flags.map(String) : [],
    metadata_update_allowed: Boolean(raw.metadata_update_allowed),
    decision_hash: String(raw.decision_hash ?? ""),
    tx_hash: txHash,
    network,
    mode: "onchain"
  };
}

function parseContractReturn(value: unknown): ContractDecision {
  // get_score / score_wallet return a JSON string; the SDK may also hand back a
  // pre-parsed object depending on the calldata return type.
  if (typeof value === "string") {
    return JSON.parse(value) as ContractDecision;
  }
  if (value && typeof value === "object") {
    return value as ContractDecision;
  }
  throw new Error(`Unexpected contract return: ${String(value)}`);
}

/**
 * Sends ONE real GenLayer transaction per estimate:
 *   1. writeContract score_wallet(wallet, evidence_json)
 *   2. wait for consensus (ACCEPTED/FINALIZED)
 *   3. readContract get_score(wallet) → committed, consensus-agreed decision
 */
export async function scoreWalletOnChain(evidence: WalletEvidence): Promise<OnChainScoreResult> {
  const config = getGenLayerConfig();
  const { client } = buildClient(config);
  const wallet = evidence.wallet;
  const evidenceJson = canonicalEvidenceJson(evidence);

  const txHash = (await client.writeContract({
    address: config.contractAddress as Address,
    functionName: "score_wallet",
    args: [wallet, evidenceJson],
    value: BigInt(0)
  })) as string;

  type WaitArgs = Parameters<typeof client.waitForTransactionReceipt>[0];
  const receipt = await client.waitForTransactionReceipt({
    hash: txHash as unknown as WaitArgs["hash"],
    status: config.waitStatus as unknown as WaitArgs["status"],
    interval: config.waitIntervalMs,
    retries: config.waitRetries
  });

  // If consensus accepted but the contract execution failed, surface it.
  const statusName = (receipt as { statusName?: string })?.statusName;
  if (statusName && !["ACCEPTED", "FINALIZED"].includes(statusName)) {
    throw new Error(`GenLayer transaction did not reach consensus (status: ${statusName})`);
  }

  const raw = await client.readContract({
    address: config.contractAddress as Address,
    functionName: "get_score",
    args: [wallet]
  });

  const decision = toDecision(parseContractReturn(raw), txHash, config.chainName);
  const explorerUrl = `${config.explorerUrl}/tx/${txHash}`;

  return { decision, txHash, network: config.chainName, explorerUrl };
}

export function isGenLayerConfigured(): boolean {
  return getGenLayerConfig().enabled;
}
