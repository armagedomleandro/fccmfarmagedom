"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { database } from "@/db/client";
import { auditLog, categories, categoryEntries, eventRoles, judgeScores, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";

const scorePattern = /^\d{1,4}(?:[.,]\d{1,2})?$/;

export async function saveScores(eventId: string, categoryId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["judge"]);
  if (event.status === "closed") throw new Error("Evento encerrado para julgamento.");
  const [judge] = await database().select({ userId: eventRoles.userId }).from(eventRoles)
    .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, user.id),
      eq(eventRoles.role, "judge"), eq(eventRoles.active, true))).limit(1);
  if (!judge) throw new Error("Apenas um juiz designado pode lançar notas.");
  const submit = form.get("intent") === "submit";
  await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select().from(categories).where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category || category.state !== "open") throw new Error("Categoria indisponível para pontuação.");
    const entries = await tx.select({ id: categoryEntries.id }).from(categoryEntries)
      .innerJoin(registrations, eq(registrations.id, categoryEntries.registrationId))
      .where(and(eq(categoryEntries.categoryId, categoryId), eq(categoryEntries.eventId, eventId),
        eq(registrations.state, "confirmed"), eq(registrations.weighinState, "fit")));
    if (!entries.length) throw new Error("Não há atletas aptos nesta categoria.");
    const existing = await tx.select().from(judgeScores).where(and(eq(judgeScores.categoryId, categoryId), eq(judgeScores.judgeUserId, user.id)));
    if (existing.some((row) => row.state === "submitted")) throw new Error("Pontuação já enviada. Solicite reabertura à coordenação.");
    for (const entry of entries) {
      const raw = String(form.get(`score-${entry.id}`) ?? "").trim();
      if ((raw && !scorePattern.test(raw)) || (submit && !raw)) throw new Error("Confira a pontuação de todos os atletas.");
      const score = raw ? raw.replace(",", ".") : null;
      const previous = existing.find((row) => row.entryId === entry.id);
      if (previous) {
        await tx.update(judgeScores).set({ score, state: submit ? "submitted" : "draft",
          submittedAt: submit ? new Date() : null, updatedAt: new Date() }).where(eq(judgeScores.id, previous.id));
      } else {
        await tx.insert(judgeScores).values({ eventId, categoryId, entryId: entry.id,
          judgeUserId: user.id, score, state: submit ? "submitted" : "draft", submittedAt: submit ? new Date() : null });
      }
      await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "judge_score",
        entityId: entry.id, operation: submit ? "submit" : "save_draft",
        before: previous ? { score: previous.score, state: previous.state } : null,
        after: { judgeUserId: user.id, score, state: submit ? "submitted" : "draft" } });
    }
  });
  revalidatePath(`/eventos/${eventId}/julgamento/${categoryId}`);
}

export async function reopenJudgeScores(eventId: string, categoryId: string, judgeId: string, form: FormData) {
  const { user, roles } = await requireEvent(eventId, ["admin", "coordination"]);
  if (!user.isDeveloper && !roles.some((role) => role === "admin" || role === "coordination")) throw new Error("Acesso não permitido.");
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 10 || reason.length > 500) throw new Error("Informe o motivo da reabertura (10 a 500 caracteres).");
  await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select({ state: categories.state }).from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category || category.state !== "open") throw new Error("Reabra a súmula antes de alterar a pontuação dos juízes.");
    const scores = await tx.select().from(judgeScores).where(and(eq(judgeScores.categoryId, categoryId), eq(judgeScores.eventId, eventId),
      eq(judgeScores.judgeUserId, judgeId), eq(judgeScores.state, "submitted")));
    if (!scores.length) throw new Error("Nenhuma nota enviada por este juiz.");
    for (const row of scores) {
      await tx.update(judgeScores).set({ state: "draft", version: sql`${judgeScores.version} + 1`, updatedAt: new Date() }).where(eq(judgeScores.id, row.id));
      await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "judge_score", entityId: row.id,
        operation: "reopen", before: { score: row.score, state: row.state, version: row.version },
        after: { state: "draft", version: row.version + 1 }, reason });
    }
  });
  revalidatePath(`/eventos/${eventId}/julgamento/${categoryId}`);
}
