import { getGenLayerConfig, GenLayerNotConfiguredError } from "./genlayer/config";
import { scoreWalletOnChain } from "./genlayer/serverClient";
import type { GenLayerDecision, WalletEvidence } from "./types";

export const GENLAYER_VALIDATOR_PROMPT = `You are an on-chain wallet reputation validator for SoulRank Protocol.
Evaluate structured wallet evidence and produce a fair, Sybil-resistant reputation score.
Reward long-term, diverse, organic activity. Penalize spam NFTs, circular transfers,
suspicious funding clusters, airdrop-farming patterns, and artificial activity.
Do not over-reward wealth alone. If evidence is insufficient, lower confidence instead of inventing data.
Output valid JSON only with approved, final_score, tier, sybil_risk, confidence, badges, flags,
reasoning_summary, and metadata_update_allowed.`;

/**
 * Produces a real GenLayer reputation decision. Authoritative scores never
 * fall back to a local heuristic.
 */
export async function requestGenLayerScore(evidence: WalletEvidence): Promise<GenLayerDecision> {
  const config = getGenLayerConfig();
  if (!config.enabled) {
    throw new GenLayerNotConfiguredError();
  }

  const { decision } = await scoreWalletOnChain(evidence);
  return decision;
}
