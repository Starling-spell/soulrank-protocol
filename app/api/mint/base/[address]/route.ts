import { NextResponse } from "next/server";
import { authorizeRelay, relayAuthError } from "@/lib/api-auth";
import { getScore } from "@/lib/store";
import { getBaseMintConfig, mintPassportOnBase } from "@/lib/base/mint";
import { isAddressLike } from "@/lib/types";

type RouteContext = { params: Promise<{ address: string }> };

// GET: report whether Base minting is configured (for the UI to show the CTA).
export async function GET() {
  const cfg = getBaseMintConfig();
  return NextResponse.json({
    enabled: cfg.enabled,
    chainId: cfg.chainId,
    chainName: cfg.chainName,
    passport: cfg.enabled ? cfg.passport : ""
  });
}

// POST: mint / refresh the soulbound passport on Base for this wallet.
export async function POST(request: Request, context: RouteContext) {
  if (!authorizeRelay(request)) {
    const denied = relayAuthError();
    return NextResponse.json({ error: denied.error }, { status: denied.status });
  }
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }
  if (!getBaseMintConfig().enabled) {
    return NextResponse.json(
      { error: "Base minting is not configured. Set BASE_PASSPORT_ADDRESS and BASE_PRIVATE_KEY in .env.local." },
      { status: 503 }
    );
  }

  try {
    const score = await getScore(address);
    const result = await mintPassportOnBase(score);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Mint failed" }, { status: 500 });
  }
}
