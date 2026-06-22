import { NextResponse } from "next/server";
import { verifyWallet } from "@/lib/store";
import { isAddressLike } from "@/lib/types";

type RouteContext = {
  params: Promise<{ address: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { address } = await context.params;
  if (!isAddressLike(address)) {
    return NextResponse.json({ error: "Invalid wallet address" }, { status: 400 });
  }

  return NextResponse.json(await verifyWallet(address));
}
