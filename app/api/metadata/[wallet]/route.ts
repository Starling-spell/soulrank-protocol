import { NextResponse } from "next/server";
import { buildMetadata } from "@/lib/metadata";
import { getScore } from "@/lib/store";
import { isAddressLike } from "@/lib/types";

type RouteContext = {
  params: Promise<{ wallet: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { wallet } = await context.params;
  if (!isAddressLike(wallet)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  const score = await getScore(wallet);
  return NextResponse.json(buildMetadata(score), {
    headers: {
      "Cache-Control": "public, max-age=60, stale-while-revalidate=300"
    }
  });
}
