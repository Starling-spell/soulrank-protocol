import { NextResponse } from "next/server";
import { collectWalletEvidence } from "@/lib/indexer";
import { canonicalEvidenceJson, toContractEvidence } from "@/lib/genlayer/evidence";
import { isAddressLike } from "@/lib/types";

type RouteContext = {
  params: Promise<{ address: string }>;
};

/**
 * Returns the canonical evidence payload (and its JSON string) for a wallet.
 * The browser uses `evidenceJson` as the argument to the GenLayer
 * `score_wallet` transaction it asks the user's wallet to sign.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  const evidence = await collectWalletEvidence(address);
  const merged = { ...evidence, wallet: address };
  return NextResponse.json({
    wallet: address,
    evidence: toContractEvidence(merged),
    evidenceJson: canonicalEvidenceJson(merged)
  });
}
