import type { WalletEvidence } from "../types";

/**
 * Maps the indexer's camelCase WalletEvidence into the snake_case payload the
 * SoulRankAIScorer contract / LLM prompt expects. Keeping this explicit (rather
 * than blindly JSON-stringifying the whole object) keeps the on-chain evidence
 * stable and the consensus hash deterministic across SDK/runtime versions.
 */
export function toContractEvidence(evidence: WalletEvidence): Record<string, unknown> {
  return {
    wallet: evidence.wallet.toLowerCase(),
    wallet_age_days: evidence.walletAgeDays,
    first_transaction_date: evidence.firstTransactionDate,
    total_transactions: evidence.totalTransactions,
    active_months: evidence.activeMonths,
    eth_balance: evidence.ethBalance,
    erc20_balance_usd: evidence.erc20BalanceUsd,
    nft_count: evidence.nftCount,
    verified_nft_collection_count: evidence.verifiedNftCollectionCount,
    average_nft_holding_days: evidence.averageNftHoldingDays,
    dao_votes: evidence.daoVotes,
    defi_protocol_count: evidence.defiProtocolCount,
    gitcoin_passport_score: evidence.gitcoinPassportScore,
    ens_owned: evidence.ensOwned,
    suspicious_funding_cluster: evidence.suspiciousFundingCluster,
    spam_nft_count: evidence.spamNftCount,
    funding_source_count: evidence.fundingSourceCount,
    circular_transfer_count: evidence.circularTransferCount,
    cross_chain_count: evidence.crossChainCount,
    builder_signals: evidence.builderSignals,
    chains: evidence.chains
  };
}

/** Canonical (sorted-key) JSON so the payload hashes identically everywhere. */
export function canonicalEvidenceJson(evidence: WalletEvidence): string {
  const payload = toContractEvidence(evidence);
  const sorted = Object.keys(payload)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = payload[key];
      return acc;
    }, {});
  return JSON.stringify(sorted);
}
