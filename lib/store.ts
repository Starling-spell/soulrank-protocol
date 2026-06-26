import { createHash } from "node:crypto";
import { requestGenLayerScore } from "./genlayer";
import { collectWalletEvidence, evidenceHash } from "./indexer";
import { buildMetadata } from "./metadata";
import { calculateScore } from "./scoring";
import { storeMetadataJson } from "./ipfs";
import type { LeaderboardRow, ScoreResult, VerificationResult, WalletEvidence } from "./types";
import { isAddressLike } from "./types";

interface WalletRecord {
  result: ScoreResult;
  history: ScoreResult[];
}

const DEMO_WALLETS = [
  "0x7B3a82d9F4e5c2f8E83b0a90809C3c482eCd7a17",
  "0x48c5f44D3B7A6c589184BbD6aB7f569ddc46a3b8",
  "0xE6F72B4dB2e1f7eA0d74C50A94B3Ce9540Dc3a5B",
  "0xb3E7fD8F2c81aE12B0eBFF13b4d6CbA6F7E00A31",
  "0x2E5f4C9F3bB9B7A0C60d0A187Fb72574D53B7D8e",
  "0x9E2D58dD8E8F1d819D5c5A39eB1C42F0C05cF27B"
];

type StoreGlobal = typeof globalThis & {
  __soulrankStore?: Map<string, WalletRecord>;
};

function store() {
  const g = globalThis as StoreGlobal;
  if (!g.__soulrankStore) {
    g.__soulrankStore = new Map<string, WalletRecord>();
  }
  return g.__soulrankStore;
}

function tokenIdForWallet(address: string) {
  return BigInt(address.toLowerCase()).toString();
}

function txHashFromParts(...parts: string[]) {
  return `0x${createHash("sha256").update(parts.join(":")).digest("hex")}`;
}

export async function scoreWallet(address: string, minted = false, evidenceOverride?: Partial<WalletEvidence>): Promise<ScoreResult> {
  if (!isAddressLike(address)) {
    throw new Error("Invalid wallet address");
  }

  const evidence = await collectWalletEvidence(address);
  const mergedEvidence: WalletEvidence = {
    ...evidence,
    ...evidenceOverride,
    wallet: address,
    lastIndexedAt: new Date().toISOString()
  };
  const deterministic = calculateScore(mergedEvidence);
  const decision = await requestGenLayerScore(mergedEvidence);
  const lastUpdated = new Date().toISOString();
  const resultBase: ScoreResult = {
    wallet: address,
    score: decision.final_score,
    tier: decision.tier,
    sybilRisk: decision.sybil_risk,
    confidence: decision.confidence,
    walletAgeDays: mergedEvidence.walletAgeDays,
    breakdown: deterministic.breakdown,
    badges: decision.badges,
    flags: decision.flags,
    evidenceHash: evidenceHash(mergedEvidence),
    metadataUri: "",
    // Real GenLayer L1 tx hash when scored on-chain; deterministic placeholder
    // only in local simulation mode.
    genLayerTxHash: decision.tx_hash ?? txHashFromParts(address, lastUpdated, decision.decision_hash),
    reasoningSummary: decision.reasoning_summary,
    lastUpdated,
    minted,
    tokenId: tokenIdForWallet(address),
    decision
  };

  const stored = await storeMetadataJson(buildMetadata({ ...resultBase, metadataUri: `/api/metadata/${address}` }));
  return {
    ...resultBase,
    metadataUri: stored.uri
  };
}

export async function getWalletRecord(address: string) {
  const key = address.toLowerCase();
  const existing = store().get(key);
  if (existing) {
    return existing;
  }

  const result = await scoreWallet(address, false);
  const record = {
    result,
    history: [result]
  };
  store().set(key, record);
  return record;
}

export async function refreshWalletScore(address: string, mint = true, evidenceOverride?: Partial<WalletEvidence>) {
  const current = await getWalletRecord(address);
  const result = await scoreWallet(address, mint || current.result.minted, evidenceOverride);
  const record = {
    result,
    history: [result, ...current.history].slice(0, 20)
  };
  store().set(address.toLowerCase(), record);
  return record;
}

export async function getScore(address: string) {
  return (await getWalletRecord(address)).result;
}

export async function verifyWallet(address: string): Promise<VerificationResult> {
  const result = await getScore(address);
  return {
    wallet: address,
    valid: result.minted && result.decision.approved && result.decision.metadata_update_allowed,
    minted: result.minted,
    tier: result.tier,
    score: result.score,
    sybilRisk: result.sybilRisk,
    tokenId: result.tokenId,
    metadataUri: result.metadataUri,
    evidenceHash: result.evidenceHash,
    lastUpdated: result.lastUpdated
  };
}

export async function getHistory(address: string) {
  return (await getWalletRecord(address)).history;
}

export async function getLeaderboard(): Promise<LeaderboardRow[]> {
  await Promise.all(DEMO_WALLETS.map((wallet) => getWalletRecord(wallet)));
  const rows = Array.from(store().values())
    .map(({ result }) => {
      const find = (label: string) => result.breakdown.find((item) => item.label === label)?.points ?? 0;
      return {
        wallet: result.wallet,
        score: result.score,
        tier: result.tier,
        sybilRisk: result.sybilRisk,
        topBadge: result.badges[0] ?? "Wallet Signal",
        nftScore: find("NFT Quality"),
        daoScore: find("DAO/Governance"),
        defiScore: find("DeFi Usage"),
        holderScore: find("Holding Age")
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 25);

  return rows.map((row, index) => ({
    rank: index + 1,
    ...row
  }));
}
