import { NextResponse } from "next/server";
import { refreshWalletScore } from "@/lib/store";
import { isAddressLike } from "@/lib/types";
import type { WalletEvidence } from "@/lib/types";

type RouteContext = {
  params: Promise<{ address: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  let body: { mint?: boolean; evidence?: Partial<WalletEvidence> } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const record = await refreshWalletScore(address, body.mint ?? true, body.evidence);
  return NextResponse.json({
    score: record.result,
    history: record.history.map((item) => ({
      score: item.score,
      tier: item.tier,
      sybilRisk: item.sybilRisk,
      confidence: item.confidence,
      evidenceHash: item.evidenceHash,
      genLayerTxHash: item.genLayerTxHash,
      lastUpdated: item.lastUpdated
    }))
  });
}
