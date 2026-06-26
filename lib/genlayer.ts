import { createHash } from "node:crypto";
import { calculateScore, tierFromScore } from "./scoring";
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
 * Produces a GenLayer reputation decision for a wallet.
 *
 * Live path (default when GENLAYER_PRIVATE_KEY + GENLAYER_CONTRACT_ADDRESS are set):
 * every call sends a REAL GenLayer transaction to the SoulRankAIScorer contract,
 * which runs the LLM Risk Analyst under validator consensus, then reads the
 * committed result back. The returned decision carries the on-chain tx_hash.
 *
 * Simulation fallback: only used when on-chain is NOT configured AND
 * GENLAYER_ALLOW_SIMULATION=true (so the app still runs before you deploy). Set
 * GENLAYER_REQUIRE_ONCHAIN=true to forbid the fallback entirely.
 */
export async function requestGenLayerScore(evidence: WalletEvidence): Promise<GenLayerDecision> {
  const config = getGenLayerConfig();

  if (config.enabled) {
    const { decision } = await scoreWalletOnChain(evidence);
    return decision;
  }

  if (config.requireOnchain) {
    throw new GenLayerNotConfiguredError();
  }

  const allowSimulation = (process.env.GENLAYER_ALLOW_SIMULATION ?? "true").toLowerCase() !== "false";
  if (!allowSimulation) {
    throw new GenLayerNotConfiguredError();
  }

  return simulateGenLayerScore(evidence);
}

/**
 * Local, deterministic stand-in for the GenLayer contract. NOT an on-chain
 * transaction — clearly tagged with mode: "simulation". Useful only for local
 * development before the contract is deployed.
 */
export function simulateGenLayerScore(evidence: WalletEvidence): GenLayerDecision {
  const deterministic = calculateScore(evidence);
  let finalScore = deterministic.score;
  const reviewNotes: string[] = [];

  if (deterministic.sybilRisk === "High") {
    finalScore = Math.max(0, finalScore - 45);
    reviewNotes.push("high-risk activity reduced the final score");
  }

  if (evidence.spamNftCount > evidence.verifiedNftCollectionCount * 3) {
    finalScore = Math.max(0, finalScore - 18);
    reviewNotes.push("spam NFT volume outweighed collection quality");
  }

  if (evidence.walletAgeDays > 700 && evidence.activeMonths > 12 && deterministic.sybilRisk === "Low") {
    finalScore = Math.min(1000, finalScore + 12);
    reviewNotes.push("long, consistent history received an organic-activity lift");
  }

  const tier = tierFromScore(finalScore);
  const approved = deterministic.sybilRisk !== "High" || deterministic.confidence >= 0.55;
  const metadata_update_allowed = approved && deterministic.confidence >= 0.35;
  const summary =
    reviewNotes.length > 0
      ? `Local simulation (no on-chain tx); ${reviewNotes.join("; ")}.`
      : "Local simulation (no on-chain tx) with no material adjustment.";

  const decisionBody = {
    approved,
    wallet: evidence.wallet,
    final_score: Math.round(finalScore),
    tier,
    sybil_risk: deterministic.sybilRisk,
    confidence: deterministic.confidence,
    reasoning_summary: summary,
    badges: deterministic.badges,
    flags: deterministic.flags,
    metadata_update_allowed
  };

  return {
    ...decisionBody,
    decision_hash: `0x${createHash("sha256").update(JSON.stringify(decisionBody)).digest("hex")}`,
    mode: "simulation"
  };
}
