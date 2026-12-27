"use server";

import { createHash } from "node:crypto";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { database } from "@/db/client";
import { athletes, auditLog, categories, categoryEntries, eventRoles, judgeScores, registrations, sheetVersions, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { canonicalJson } from "@/lib/canonical-json";

const scorePattern = /^\d{1,4}(?:[.,]\d{1,2})?$/;

export type SheetSnapshot = {
  event: { name: string; startsOn: string | null; timezone: string };
  category: { name: string; division: string };
  generatedAt: string;
  rows: { entryId: string; bib: number; name: string; trainerName: string; points: string }[];
  submittedScores: { entryId: string; judgeId: string; score: string; version: number }[];
  calculation: "manual-confirmed-by-coordination";
};

export async function closeSheet(eventId: string, categoryId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId, ["admin", "coordination"]);
  if (!user.isDeveloper && !roles.some((role) => role === "admin" || role === "coordination")) {
    throw new Error("Acesso não permitido.");
  }
  const db = database();
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select().from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category || category.state === "archived" || category.state === "closed") {
      throw new Error("A categoria não está aberta para fechamento.");
    }
    const entries = await tx.select({ entryId: categoryEntries.id, bib: registrations.bibNumber,
      name: athletes.fullName, trainerName: registrations.trainerName }).from(categoryEntries)
      .innerJoin(registrations, eq(registrations.id, categoryEntries.registrationId))
      .innerJoin(athletes, eq(athletes.id, registrations.athleteId))
      .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.categoryId, categoryId),
        eq(registrations.state, "confirmed"), eq(registrations.weighinState, "fit"), isNotNull(registrations.bibNumber)))
      .orderBy(registrations.bibNumber);
    if (!entries.length) throw new Error("Não há atletas aptos e numerados nesta categoria.");
    const rows = entries.map((entry) => {
      const raw = String(form.get(`points-${entry.entryId}`) ?? "").trim();
      if (!scorePattern.test(raw)) throw new Error(`Informe a pontuação de ${entry.name} (até duas casas decimais).`);
      return { entryId: entry.entryId, bib: entry.bib!, name: entry.name,
        trainerName: entry.trainerName ?? "", points: raw.replace(",", ".") };
    });
    const submittedScores = await tx.select({ entryId: judgeScores.entryId, judgeId: judgeScores.judgeUserId,
      score: judgeScores.score, version: judgeScores.version }).from(judgeScores)
      .where(and(eq(judgeScores.eventId, eventId), eq(judgeScores.categoryId, categoryId), eq(judgeScores.state, "submitted")));
    const judges = await tx.select({ id: eventRoles.userId }).from(eventRoles)
      .innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.role, "judge"),
        eq(eventRoles.active, true), eq(users.active, true)));
    if (judges.length !== 5) throw new Error("Designe exatamente cinco juízes ativos antes de fechar a súmula.");
    const judgeIds = new Set(judges.map((judge) => judge.id));
    if (entries.some((entry) => new Set(submittedScores.filter((score) =>
      score.entryId === entry.entryId && judgeIds.has(score.judgeId) && score.score !== null)
      .map((score) => score.judgeId)).size !== 5)) {
      throw new Error("Todos os cinco juízes precisam enviar pontuação para cada atleta apto.");
    }
    const [latest] = await tx.select({ version: sheetVersions.version }).from(sheetVersions)
      .where(and(eq(sheetVersions.eventId, eventId), eq(sheetVersions.categoryId, categoryId)))
      .orderBy(desc(sheetVersions.version)).limit(1);
    const version = (latest?.version ?? 0) + 1;
    const snapshot: SheetSnapshot = {
      event: { name: event.name, startsOn: event.startsOn, timezone: event.timezone },
      category: { name: category.name, division: category.division }, generatedAt: new Date().toISOString(),
      rows, submittedScores: submittedScores.filter((item) => item.score !== null).map((item) => ({
        entryId: item.entryId, judgeId: item.judgeId, score: item.score!, version: item.version,
      })),
      calculation: "manual-confirmed-by-coordination",
    };
    const contentHash = createHash("sha256").update(canonicalJson(snapshot)).digest("hex");
    const [sheet] = await tx.insert(sheetVersions).values({ eventId, categoryId, version, status: "closed",
      generatedBy: user.id, contentHash, snapshot }).returning({ id: sheetVersions.id });
    await tx.update(categories).set({ state: "closed" }).where(eq(categories.id, categoryId));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "sheet_version", entityId: sheet.id,
      operation: "close", before: { categoryState: category.state },
      after: { categoryState: "closed", version, contentHash, athletes: rows.length } });
  });
  revalidatePath(`/eventos/${eventId}/sumulas/${categoryId}`);
  revalidatePath(`/eventos/${eventId}/sumulas`);
  revalidatePath(`/eventos/${eventId}/julgamento`);
}

export async function reopenSheet(eventId: string, categoryId: string, form: FormData) {
  const { user, roles } = await requireEvent(eventId, ["admin", "coordination"]);
  if (!user.isDeveloper && !roles.some((role) => role === "admin" || role === "coordination")) {
    throw new Error("Acesso não permitido.");
  }
  const reason = String(form.get("reason") ?? "").trim();
  if (reason.length < 10 || reason.length > 500) throw new Error("Informe o motivo da reabertura (10 a 500 caracteres).");
  await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select().from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category || category.state !== "closed") throw new Error("A súmula não está fechada.");
    const [latest] = await tx.select().from(sheetVersions)
      .where(and(eq(sheetVersions.eventId, eventId), eq(sheetVersions.categoryId, categoryId)))
      .orderBy(desc(sheetVersions.version)).limit(1);
    if (!latest) throw new Error("Versão fechada não encontrada.");
    await tx.update(categories).set({ state: "open" }).where(eq(categories.id, categoryId));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "sheet_version", entityId: latest.id,
      operation: "reopen", before: { categoryState: "closed", version: latest.version },
      after: { categoryState: "open", nextVersion: latest.version + 1 }, reason });
  });
  revalidatePath(`/eventos/${eventId}/sumulas/${categoryId}`);
  revalidatePath(`/eventos/${eventId}/sumulas`);
  revalidatePath(`/eventos/${eventId}/julgamento`);
}
