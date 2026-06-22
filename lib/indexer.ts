import { createHash } from "node:crypto";
import type { WalletEvidence } from "./types";
import { isAddressLike } from "./types";

const CHAINS = ["Ethereum", "Base", "Arbitrum", "Optimism", "Polygon", "Zora"];

function hashToInt(seed: string, salt: string, max: number) {
  const digest = createHash("sha256").update(`${seed}:${salt}`).digest("hex");
  return parseInt(digest.slice(0, 10), 16) % max;
}

function pickChains(address: string) {
  const count = 1 + hashToInt(address, "chain-count", CHAINS.length);
  return CHAINS.filter((_, index) => hashToInt(address, `chain-${index}`, 100) < count * 17).slice(0, Math.max(1, count));
}

export function evidenceHash(evidence: WalletEvidence) {
  return `ipfs://soulrank-evidence/${createHash("sha256").update(JSON.stringify(evidence)).digest("hex")}`;
}

export async function collectWalletEvidence(address: string): Promise<WalletEvidence> {
  if (!isAddressLike(address)) {
    throw new Error("Invalid wallet address");
  }

  const lower = address.toLowerCase();
  const walletAgeDays = 35 + hashToInt(lower, "age", 1550);
  const firstTransactionDate = new Date(Date.now() - walletAgeDays * 24 * 60 * 60 * 1000).toISOString();
  const activeMonths = Math.max(1, Math.min(Math.ceil(walletAgeDays / 30), 1 + hashToInt(lower, "active-months", 44)));
  const suspiciousFundingCluster = hashToInt(lower, "cluster", 100) > 85;
  const spamNftCount = suspiciousFundingCluster ? 6 + hashToInt(lower, "spam-heavy", 28) : hashToInt(lower, "spam", 8);
  const verifiedNftCollectionCount = hashToInt(lower, "verified-nfts", 12);

  return {
    wallet: address,
    firstTransactionDate,
    walletAgeDays,
    totalTransactions: 12 + hashToInt(lower, "tx", 2600),
    activeMonths,
    ethBalance: Number((hashToInt(lower, "eth", 620) / 37).toFixed(3)),
    erc20BalanceUsd: hashToInt(lower, "erc20", 250000),
    nftCount: verifiedNftCollectionCount + hashToInt(lower, "nfts", 95),
    verifiedNftCollectionCount,
    averageNftHoldingDays: 10 + hashToInt(lower, "nft-age", 910),
    daoVotes: hashToInt(lower, "dao", 32),
    defiProtocolCount: hashToInt(lower, "defi", 14),
    gitcoinPassportScore: hashToInt(lower, "gitcoin", 101),
    ensOwned: hashToInt(lower, "ens", 100) > 48,
    suspiciousFundingCluster,
    spamNftCount,
    fundingSourceCount: suspiciousFundingCluster ? 1 : 1 + hashToInt(lower, "funding-source", 8),
    circularTransferCount: suspiciousFundingCluster ? 2 + hashToInt(lower, "circular-heavy", 9) : hashToInt(lower, "circular", 4),
    crossChainCount: hashToInt(lower, "cross-chain", 6),
    builderSignals: hashToInt(lower, "builder", 8),
    lastIndexedAt: new Date().toISOString(),
    chains: pickChains(lower)
  };
}

export function normalizeEvidencePatch(address: string, patch: Partial<WalletEvidence> = {}): WalletEvidence {
  const baseDate = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();
  return {
    wallet: address,
    firstTransactionDate: patch.firstTransactionDate ?? baseDate,
    walletAgeDays: patch.walletAgeDays ?? 365,
    totalTransactions: patch.totalTransactions ?? 150,
    activeMonths: patch.activeMonths ?? 8,
    ethBalance: patch.ethBalance ?? 1.2,
    erc20BalanceUsd: patch.erc20BalanceUsd ?? 8400,
    nftCount: patch.nftCount ?? 18,
    verifiedNftCollectionCount: patch.verifiedNftCollectionCount ?? 4,
    averageNftHoldingDays: patch.averageNftHoldingDays ?? 210,
    daoVotes: patch.daoVotes ?? 3,
    defiProtocolCount: patch.defiProtocolCount ?? 4,
    gitcoinPassportScore: patch.gitcoinPassportScore ?? 58,
    ensOwned: patch.ensOwned ?? false,
    suspiciousFundingCluster: patch.suspiciousFundingCluster ?? false,
    spamNftCount: patch.spamNftCount ?? 0,
    fundingSourceCount: patch.fundingSourceCount ?? 2,
    circularTransferCount: patch.circularTransferCount ?? 0,
    crossChainCount: patch.crossChainCount ?? 2,
    builderSignals: patch.builderSignals ?? 0,
    lastIndexedAt: new Date().toISOString(),
    chains: patch.chains ?? ["Ethereum", "Base"]
  };
}
