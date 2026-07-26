import { NextResponse } from "next/server";
import { collectWalletEvidence, evidenceHash } from "@/lib/indexer";
import { calculateScore } from "@/lib/scoring";
import { isAddressLike } from "@/lib/types";

type RouteContext = { params: Promise<{ address: string }> };

/**
 * Returns non-authoritative display data only. It never invokes GenLayer and
 * never uses a server signer; the browser merges this breakdown with the
 * consensus result produced by the user's signed transaction.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  try {
    const evidence = await collectWalletEvidence(address);
    const calculated = calculateScore(evidence);
    return NextResponse.json({
      wallet: address,
      walletAgeDays: evidence.walletAgeDays,
      breakdown: calculated.breakdown,
      evidenceHash: evidenceHash(evidence),
      lastIndexedAt: evidence.lastIndexedAt
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to build wallet preview" },
      { status: 500 }
    );
  }
}
