import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { database } from "@/db/client";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    await database().execute(sql`select 1`);
    return NextResponse.json({ status: "ready" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503,
      headers: { "Cache-Control": "no-store" } });
  }
}
