import { NextResponse } from "next/server";
import { getScore } from "@/lib/store";
import { isAddressLike } from "@/lib/types";

type RouteContext = {
  params: Promise<{ address: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  const score = await getScore(address);
  return NextResponse.json({
    wallet: address,
    sybilRisk: score.sybilRisk,
    confidence: score.confidence,
    flags: score.flags,
    evidenceHash: score.evidenceHash,
    lastUpdated: score.lastUpdated
  });
}
