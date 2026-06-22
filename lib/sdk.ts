import type { ScoreResult, SybilRisk, Tier, VerificationResult } from "./types";

type ScoreApiResponse = {
  score: ScoreResult;
  history: Array<
    Pick<ScoreResult, "score" | "tier" | "sybilRisk" | "confidence" | "evidenceHash" | "genLayerTxHash" | "lastUpdated">
  >;
};

type TierApiResponse = {
  wallet: string;
  tier: Tier;
  score: number;
  minted: boolean;
  tokenId: string;
  lastUpdated: string;
};

type SybilRiskApiResponse = {
  wallet: string;
  sybilRisk: SybilRisk;
  confidence: number;
  flags: string[];
  evidenceHash: string;
  lastUpdated: string;
};

async function readJson<T>(path: string, baseUrl = ""): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`);
  if (!response.ok) {
    throw new Error(`SoulRank API request failed: ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export async function getWalletScore(address: string, baseUrl = "") {
  return readJson<ScoreApiResponse>(`/api/score/${address}`, baseUrl);
}

export async function getWalletTier(address: string, baseUrl = "") {
  return readJson<TierApiResponse>(`/api/tier/${address}`, baseUrl);
}

export async function getSybilRisk(address: string, baseUrl = "") {
  return readJson<SybilRiskApiResponse>(`/api/sybil-risk/${address}`, baseUrl);
}

export async function verifySoulRank(address: string, baseUrl = "") {
  return readJson<VerificationResult>(`/api/verify/${address}`, baseUrl);
}
