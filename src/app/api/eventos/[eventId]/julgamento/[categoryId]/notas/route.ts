import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { database } from "@/db/client";
import { categories, judgeScores, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";

export async function GET(_request: Request, { params }: {
  params: Promise<{ eventId: string; categoryId: string }>;
}) {
  const { eventId, categoryId } = await params;
  if (!z.uuid().safeParse(eventId).success || !z.uuid().safeParse(categoryId).success) {
    return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
  }
  await requireEvent(eventId, ["admin", "coordination", "judge"]);
  const db = database();
  const [category] = await db.select({ id: categories.id }).from(categories)
    .where(and(eq(categories.eventId, eventId), eq(categories.id, categoryId))).limit(1);
  if (!category) return NextResponse.json({ error: "Categoria não encontrada." }, { status: 404 });
  const scores = await db.select({ entryId: judgeScores.entryId, judgeId: judgeScores.judgeUserId,
    judge: users.displayName, score: judgeScores.score }).from(judgeScores)
    .innerJoin(users, eq(users.id, judgeScores.judgeUserId))
    .where(and(eq(judgeScores.eventId, eventId), eq(judgeScores.categoryId, categoryId),
      eq(judgeScores.state, "submitted")));
  return NextResponse.json({ scores }, { headers: { "Cache-Control": "private, no-store" } });
}
