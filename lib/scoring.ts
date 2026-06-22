import type { ScoreBreakdownItem, SybilRisk, Tier, WalletEvidence } from "./types";

const CATEGORY_MAX = {
  wallet_age: 150,
  transaction_activity: 150,
  nft_holdings: 200,
  nft_holding_age: 100,
  balance_assets: 100,
  defi_usage: 100,
  dao_governance: 70,
  social_identity: 50,
  gitcoin_proofs: 50,
  sybil_resistance: 30
} as const;

const LABELS = {
  wallet_age: "Wallet Age",
  transaction_activity: "Activity",
  nft_holdings: "NFT Quality",
  nft_holding_age: "Holding Age",
  balance_assets: "Assets",
  defi_usage: "DeFi Usage",
  dao_governance: "DAO/Governance",
  social_identity: "Identity",
  gitcoin_proofs: "Proof Signals",
  sybil_resistance: "Sybil Resistance"
} as const;

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value));
}

function points(key: keyof typeof CATEGORY_MAX, raw: number): ScoreBreakdownItem {
  const maxPoints = CATEGORY_MAX[key];
  const normalized = clamp(raw);
  return {
    key,
    label: LABELS[key],
    raw: Number(normalized.toFixed(1)),
    maxPoints,
    points: Math.round((normalized / 100) * maxPoints),
    weight: maxPoints / 10
  };
}

export function tierFromScore(score: number): Tier {
  if (score >= 850) return "Diamond";
  if (score >= 700) return "Platinum";
  if (score >= 500) return "Gold";
  if (score >= 300) return "Silver";
  if (score >= 150) return "Bronze";
  return "Unknown";
}

export function calculateScore(evidence: WalletEvidence) {
  const totalAssetUsd = evidence.erc20BalanceUsd + evidence.ethBalance * 3400;
  const ageRaw = Math.min(100, evidence.walletAgeDays / 10) * 0.68 + Math.min(32, evidence.activeMonths * 1.6);
  const dormancyPenalty = evidence.activeMonths < Math.max(2, evidence.walletAgeDays / 120) ? 14 : 0;
  const farmingSpikePenalty = evidence.walletAgeDays < 90 && evidence.totalTransactions > 600 ? 24 : 0;

  const activityRaw =
    Math.log10(evidence.totalTransactions + 1) * 28 +
    Math.min(28, evidence.activeMonths * 1.7) +
    Math.min(18, evidence.crossChainCount * 4) -
    farmingSpikePenalty;

  const nftRaw =
    Math.min(34, evidence.nftCount * 1.2) +
    Math.min(38, evidence.verifiedNftCollectionCount * 7) +
    Math.min(18, Math.max(0, evidence.nftCount - evidence.spamNftCount) * 0.5) -
    Math.min(42, evidence.spamNftCount * 4.5);

  const nftAgeRaw = Math.min(100, Math.log10(evidence.averageNftHoldingDays + 1) * 34);
  const balanceRaw = Math.min(100, Math.log10(totalAssetUsd + 1) * 20);
  const defiRaw = Math.min(100, evidence.defiProtocolCount * 16 + evidence.crossChainCount * 5);
  const daoRaw = Math.min(100, evidence.daoVotes * 9 + Math.min(20, evidence.activeMonths));
  const socialRaw = (evidence.ensOwned ? 36 : 0) + Math.min(36, evidence.builderSignals * 8) + Math.min(18, evidence.crossChainCount * 4);
  const gitcoinRaw = evidence.gitcoinPassportScore;
  const sybilRaw =
    100 -
    (evidence.suspiciousFundingCluster ? 42 : 0) -
    Math.min(26, evidence.spamNftCount * 2.6) -
    Math.min(18, evidence.circularTransferCount * 4.5) -
    (evidence.fundingSourceCount <= 1 && evidence.totalTransactions > 450 ? 10 : 0);

  const breakdown = [
    points("wallet_age", ageRaw - dormancyPenalty),
    points("transaction_activity", activityRaw),
    points("nft_holdings", nftRaw),
    points("nft_holding_age", nftAgeRaw),
    points("balance_assets", balanceRaw),
    points("defi_usage", defiRaw),
    points("dao_governance", daoRaw),
    points("social_identity", socialRaw),
    points("gitcoin_proofs", gitcoinRaw),
    points("sybil_resistance", sybilRaw)
  ];

  let score = breakdown.reduce((sum, item) => sum + item.points, 0);
  const flags = detectFlags(evidence, sybilRaw, farmingSpikePenalty > 0, dormancyPenalty > 0);
  if (flags.includes("SUSPICIOUS_CLUSTER")) score -= 35;
  if (flags.includes("SPAM_NFT_HEAVY")) score -= 25;
  if (flags.includes("CIRCULAR_TRANSFER_PATTERN")) score -= 18;
  score = clamp(Math.round(score), 0, 1000);

  const sybilRisk = sybilRiskFromEvidence(evidence, sybilRaw);
  const confidence = calculateConfidence(evidence, flags);
  const badges = assignBadges(evidence, score, sybilRisk);

  return {
    score,
    tier: tierFromScore(score),
    sybilRisk,
    confidence,
    breakdown,
    badges,
    flags
  };
}

function detectFlags(evidence: WalletEvidence, sybilRaw: number, farmingSpike: boolean, dormant: boolean) {
  const flags: string[] = [];
  if (evidence.suspiciousFundingCluster) flags.push("SUSPICIOUS_CLUSTER");
  if (evidence.spamNftCount >= 10) flags.push("SPAM_NFT_HEAVY");
  if (evidence.circularTransferCount >= 5) flags.push("CIRCULAR_TRANSFER_PATTERN");
  if (farmingSpike) flags.push("NEW_WALLET_ACTIVITY_SPIKE");
  if (dormant) flags.push("DORMANT_WALLET_PENALTY");
  if (sybilRaw < 44) flags.push("HIGH_SYBIL_RISK");
  return flags;
}

function sybilRiskFromEvidence(evidence: WalletEvidence, sybilRaw: number): SybilRisk {
  if (sybilRaw < 42 || evidence.suspiciousFundingCluster || evidence.circularTransferCount >= 7) return "High";
  if (sybilRaw < 72 || evidence.spamNftCount >= 6) return "Medium";
  return "Low";
}

function calculateConfidence(evidence: WalletEvidence, flags: string[]) {
  const evidenceDepth =
    Math.min(0.25, evidence.walletAgeDays / 2400) +
    Math.min(0.25, evidence.totalTransactions / 2600) +
    Math.min(0.2, evidence.activeMonths / 60) +
    Math.min(0.15, evidence.chains.length / 12) +
    Math.min(0.15, (evidence.daoVotes + evidence.defiProtocolCount + evidence.verifiedNftCollectionCount) / 65);

  const penalty = flags.includes("HIGH_SYBIL_RISK") ? 0.15 : flags.length * 0.025;
  return Number(clamp(0.48 + evidenceDepth - penalty, 0.22, 0.98).toFixed(2));
}

function assignBadges(evidence: WalletEvidence, score: number, sybilRisk: SybilRisk) {
  const badges: string[] = [];
  if (evidence.walletAgeDays > 900) badges.push("Long-Term Holder");
  if (evidence.walletAgeDays > 1300) badges.push("Early Wallet");
  if (evidence.nftCount >= 20 && evidence.verifiedNftCollectionCount >= 3) badges.push("NFT Collector");
  if (evidence.verifiedNftCollectionCount >= 7) badges.push("Blue-Chip Holder");
  if (evidence.daoVotes >= 5) badges.push("DAO Voter");
  if (evidence.defiProtocolCount >= 5) badges.push("DeFi Native");
  if (evidence.gitcoinPassportScore >= 65) badges.push("Public Goods Supporter");
  if (evidence.ensOwned) badges.push("ENS Holder");
  if (sybilRisk === "Low") badges.push("Low Sybil Risk");
  if (evidence.crossChainCount >= 3) badges.push("Cross-Chain User");
  if (evidence.builderSignals >= 4) badges.push("Builder Wallet");
  if (score >= 700) badges.push("High Confidence Identity");
  if (badges.length === 0) badges.push("Emerging Wallet");
  return badges.slice(0, 7);
}
