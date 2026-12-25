"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { database } from "@/db/client";
import { athletes, auditLog, categories, categoryEntries, guardianConsents, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { withinWindow } from "@/lib/dates";

const uuid = z.uuid();

export async function createAthlete(eventId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin", "credentialing"]);
  const input = z.object({ fullName: z.string().trim().min(3).max(160), birthDate: z.iso.date() })
    .parse({ fullName: form.get("fullName"), birthDate: form.get("birthDate") });
  if (input.birthDate > new Date().toISOString().slice(0, 10)) throw new Error("Nascimento não pode estar no futuro.");
  const db = database();
  await db.transaction(async (tx) => {
    const [athlete] = await tx.insert(athletes).values({ organizerId: event.organizerId, ...input }).returning({ id: athletes.id });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "athlete", entityId: athlete.id,
      operation: "create", after: { fullName: input.fullName } });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
}

function ageAt(birthDate: string, atDate: string) {
  const [y, m, d] = birthDate.split("-").map(Number);
  const [ay, am, ad] = atDate.split("-").map(Number);
  return ay - y - (am < m || (am === m && ad < d) ? 1 : 0);
}

export async function registerAthlete(eventId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin", "credentialing"]);
  if (event.status === "closed") throw new Error("Evento encerrado para inscrições.");
  const athleteId = uuid.parse(form.get("athleteId"));
  const trainerName = z.string().trim().max(160).parse(String(form.get("trainerName") ?? ""));
  const ids = [...new Set(form.getAll("categoryId").map(String))].map((id) => uuid.parse(id));
  if (!ids.length) throw new Error("Selecione ao menos uma categoria.");
  const reason = String(form.get("exceptionReason") ?? "").trim();
  const outsideWindow = !withinWindow(new Date(), event.registrationOpensAt, event.registrationClosesAt);
  if (outsideWindow && ((!user.isDeveloper && !(await hasAdminRole(eventId, user.id))) || reason.length < 10)) {
    throw new Error("Inscrição fora do prazo. O administrador deve informar o motivo da exceção.");
  }
  const db = database();
  const [athlete] = await db.select().from(athletes).where(and(eq(athletes.id, athleteId), eq(athletes.organizerId, event.organizerId))).limit(1);
  if (!athlete || !athlete.birthDate || !event.startsOn) throw new Error("Confira a data de nascimento e a data do evento.");
  const selected = await db.select().from(categories).where(and(eq(categories.eventId, eventId), inArray(categories.id, ids), eq(categories.state, "open")));
  if (selected.length !== ids.length) throw new Error("Categoria inválida ou arquivada neste evento.");
  const minor = ageAt(athlete.birthDate, event.startsOn) < 18;
  const guardianName = String(form.get("guardianName") ?? "").trim();
  const consentReference = String(form.get("consentReference") ?? "").trim();
  if (minor && (guardianName.length < 3 || consentReference.length < 3 || form.get("consentConfirmed") !== "on")) {
    throw new Error("A inscrição do menor exige autorização do responsável e referência da evidência.");
  }
  await db.transaction(async (tx) => {
    for (const categoryId of [...ids].sort()) {
      await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    }
    const current = await tx.select({ id: categories.id, state: categories.state }).from(categories)
      .where(and(eq(categories.eventId, eventId), inArray(categories.id, ids)));
    if (current.length !== ids.length || current.some((item) => item.state !== "open")) {
      throw new Error("Uma categoria foi fechada ou alterada durante a inscrição. Atualize a página.");
    }
    const [registration] = await tx.insert(registrations).values({ eventId, athleteId,
      trainerName: trainerName || null, state: "confirmed" }).returning({ id: registrations.id });
    await tx.insert(categoryEntries).values(ids.map((categoryId) => ({ eventId, registrationId: registration.id, categoryId })));
    if (minor) await tx.insert(guardianConsents).values({ athleteId, eventId, guardianName,
      consentAt: new Date(), recordedBy: user.id, evidenceKey: consentReference });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "registration", entityId: registration.id,
      operation: "confirm", after: { athleteId, categories: ids, trainerName }, reason: outsideWindow ? reason : null });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/inicio`);
}

async function hasAdminRole(eventId: string, userId: string) {
  const { eventRoles } = await import("@/db/schema");
  const [row] = await database().select({ role: eventRoles.role }).from(eventRoles)
    .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, userId), eq(eventRoles.role, "admin"), eq(eventRoles.active, true))).limit(1);
  return Boolean(row);
}
