import { NextResponse } from "next/server";
import { getBaseMintConfig } from "@/lib/base/mint";
import { getGenLayerConfig } from "@/lib/genlayer/config";

export async function GET() {
  const genLayer = getGenLayerConfig();
  const base = getBaseMintConfig();
  const relayProtected = Boolean((process.env.RELAYER_API_SECRET ?? "").trim());

  return NextResponse.json(
    {
      ok: genLayer.enabled,
      services: {
        genlayer: {
          configured: genLayer.enabled,
          chain: genLayer.chainName,
          consensusRequired: true
        },
        basePassport: {
          configured: base.enabled,
          chainId: base.chainId,
          chainName: base.chainName
        },
        relay: {
          configured: relayProtected,
          protected: true
        }
      }
    },
    { status: genLayer.enabled ? 200 : 503 }
  );
}
