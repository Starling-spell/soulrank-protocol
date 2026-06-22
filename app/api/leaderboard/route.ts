import { NextResponse } from "next/server";
import { getLeaderboard } from "@/lib/store";

export async function GET() {
  return NextResponse.json({
    rows: await getLeaderboard()
  });
}
