import { NextResponse } from "next/server";
import { getHistory, getScore } from "@/lib/store";
import { isAddressLike } from "@/lib/types";

type RouteContext = {
  params: Promise<{ address: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  const [score, history] = await Promise.all([getScore(address), getHistory(address)]);
  return NextResponse.json({
    score,
    history: history.map((item) => ({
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
