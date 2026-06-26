export type Tier = "Unknown" | "Bronze" | "Silver" | "Gold" | "Platinum" | "Diamond";

export type SybilRisk = "Low" | "Medium" | "High";

export type ScoreCategory =
  | "wallet_age"
  | "transaction_activity"
  | "nft_holdings"
  | "nft_holding_age"
  | "balance_assets"
  | "defi_usage"
  | "dao_governance"
  | "social_identity"
  | "gitcoin_proofs"
  | "sybil_resistance";

export interface WalletEvidence {
  wallet: string;
  firstTransactionDate: string;
  walletAgeDays: number;
  totalTransactions: number;
  activeMonths: number;
  ethBalance: number;
  erc20BalanceUsd: number;
  nftCount: number;
  verifiedNftCollectionCount: number;
  averageNftHoldingDays: number;
  daoVotes: number;
  defiProtocolCount: number;
  gitcoinPassportScore: number;
  ensOwned: boolean;
  suspiciousFundingCluster: boolean;
  spamNftCount: number;
  fundingSourceCount: number;
  circularTransferCount: number;
  crossChainCount: number;
  builderSignals: number;
  lastIndexedAt: string;
  chains: string[];
}

export interface ScoreBreakdownItem {
  key: ScoreCategory;
  label: string;
  raw: number;
  maxPoints: number;
  points: number;
  weight: number;
}

export interface GenLayerDecision {
  approved: boolean;
  wallet: string;
  final_score: number;
  tier: Tier;
  sybil_risk: SybilRisk;
  confidence: number;
  reasoning_summary: string;
  badges: string[];
  flags: string[];
  metadata_update_allowed: boolean;
  decision_hash: string;
  /** Real GenLayer L1 transaction hash for this estimate (on-chain mode). */
  tx_hash?: string;
  /** Network the estimate was scored on (e.g. "studionet"). */
  network?: string;
  /** How the decision was produced. */
  mode?: "onchain" | "simulation";
}

export interface ScoreResult {
  wallet: string;
  score: number;
  tier: Tier;
  sybilRisk: SybilRisk;
  confidence: number;
  walletAgeDays: number;
  breakdown: ScoreBreakdownItem[];
  badges: string[];
  flags: string[];
  evidenceHash: string;
  metadataUri: string;
  genLayerTxHash: string;
  reasoningSummary: string;
  lastUpdated: string;
  minted: boolean;
  tokenId: string;
  decision: GenLayerDecision;
}

export interface LeaderboardRow {
  rank: number;
  wallet: string;
  score: number;
  tier: Tier;
  sybilRisk: SybilRisk;
  topBadge: string;
  nftScore: number;
  daoScore: number;
  defiScore: number;
  holderScore: number;
}

export interface VerificationResult {
  wallet: string;
  valid: boolean;
  minted: boolean;
  tier: Tier;
  score: number;
  sybilRisk: SybilRisk;
  tokenId: string;
  metadataUri: string;
  evidenceHash: string;
  lastUpdated: string;
}

export function shortAddress(address: string) {
  if (address.length <= 12) {
    return address;
  }
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function isAddressLike(address: string) {
  return /^0x[a-fA-F0-9]{40}$/.test(address);
}
