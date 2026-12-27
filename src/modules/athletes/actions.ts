"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { database } from "@/db/client";
import { athletes, auditLog, cancellationRequests, categories, categoryEntries, guardianConsents, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { withinWindow } from "@/lib/dates";
import { encryptPersonalData } from "@/lib/personal-data";

const uuid = z.uuid();

export async function createAthlete(eventId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin", "credentialing"]);
  const input = z.object({ fullName: z.string().trim().min(3).max(160), birthDate: z.iso.date() })
    .parse({ fullName: form.get("fullName"), birthDate: form.get("birthDate") });
  const rawAddress = {
    cep: String(form.get("address-cep") ?? "").replace(/\D/g, ""),
    street: String(form.get("address-street") ?? "").trim(),
    number: String(form.get("address-number") ?? "").trim(),
    complement: String(form.get("address-complement") ?? "").trim(),
    neighborhood: String(form.get("address-neighborhood") ?? "").trim(),
    city: String(form.get("address-city") ?? "").trim(),
    state: String(form.get("address-state") ?? "").trim().toUpperCase(),
  };
  const hasAddress = Object.values(rawAddress).some(Boolean);
  const address = hasAddress ? z.object({
    cep: z.string().regex(/^\d{8}$/, "CEP deve ter oito dígitos."),
    street: z.string().max(160), number: z.string().min(1).max(20),
    complement: z.string().max(80), neighborhood: z.string().max(100),
    city: z.string().min(2).max(100), state: z.string().regex(/^[A-Z]{2}$/),
  }).parse(rawAddress) : null;
  if (input.birthDate > new Date().toISOString().slice(0, 10)) throw new Error("Nascimento não pode estar no futuro.");
  const db = database();
  await db.transaction(async (tx) => {
    const [athlete] = await tx.insert(athletes).values({ organizerId: event.organizerId, ...input,
      addressEncrypted: address ? encryptPersonalData(address) : null }).returning({ id: athletes.id });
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
  if (event.status !== "open") throw new Error("Abra o evento antes de confirmar inscrições.");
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

export async function updateTrainer(eventId: string, registrationId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin", "credentialing"]);
  if (event.status === "closed") throw new Error("Evento encerrado para alterações.");
  const id = uuid.parse(registrationId);
  const trainerName = z.string().trim().max(160).parse(String(form.get("trainerName") ?? "")) || null;
  await database().transaction(async (tx) => {
    const assigned = await tx.select({ id: categories.id, state: categories.state }).from(categoryEntries)
      .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
      .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.registrationId, id)))
      .orderBy(categories.id);
    if (!assigned.length) throw new Error("Inscrição não encontrada neste evento.");
    for (const category of assigned) {
      await tx.execute(sql`SELECT id FROM categories WHERE id = ${category.id} AND event_id = ${eventId} FOR UPDATE`);
    }
    const current = await tx.select({ state: categories.state }).from(categories)
      .where(and(eq(categories.eventId, eventId), inArray(categories.id, assigned.map((item) => item.id))));
    if (current.some((item) => item.state === "closed" || item.state === "archived")) {
      throw new Error("Reabra a súmula antes de alterar o treinador.");
    }
    const [registration] = await tx.select({ trainerName: registrations.trainerName }).from(registrations)
      .where(and(eq(registrations.id, id), eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"))).limit(1);
    if (!registration) throw new Error("Inscrição confirmada não encontrada.");
    if (registration.trainerName === trainerName) return;
    await tx.update(registrations).set({ trainerName, version: sql`${registrations.version} + 1` })
      .where(and(eq(registrations.id, id), eq(registrations.eventId, eventId)));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "registration", entityId: id,
      operation: "update_trainer", before: { trainerName: registration.trainerName }, after: { trainerName } });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/sumulas`);
}

export async function confirmSignedRegistration(eventId: string, registrationId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin", "credentialing"]);
  if (event.status === "closed") throw new Error("Evento encerrado para conferência de fichas.");
  const id = uuid.parse(registrationId);
  const reference = z.string().trim().min(3).max(160).parse(String(form.get("reference") ?? ""));
  await database().transaction(async (tx) => {
    const [record] = await tx.select({ state: registrations.state, signedAt: registrations.signedAt })
      .from(registrations).where(and(eq(registrations.id, id), eq(registrations.eventId, eventId))).limit(1);
    if (!record || record.state !== "confirmed") throw new Error("Inscrição confirmada não encontrada.");
    if (record.signedAt) throw new Error("Esta ficha já foi conferida.");
    const [updated] = await tx.update(registrations).set({ signedAt: new Date(),
      signedBy: user.id, signedReference: reference, version: sql`${registrations.version} + 1` })
      .where(and(eq(registrations.id, id), eq(registrations.eventId, eventId),
        eq(registrations.state, "confirmed"), sql`${registrations.signedAt} IS NULL`))
      .returning({ signedAt: registrations.signedAt });
    if (!updated) throw new Error("Ficha já conferida por outro operador. Atualize a página.");
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "registration", entityId: id,
      operation: "confirm_signed_form", after: { signedAt: updated.signedAt, reference } });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/pesagem`);
}

export async function withdrawRegistration(eventId: string, registrationId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin", "credentialing"]);
  if (event.status === "closed") throw new Error("Evento encerrado para alterações.");
  const id = uuid.parse(registrationId);
  const reason = z.string().trim().min(10).max(500).parse(String(form.get("reason") ?? ""));
  await database().transaction(async (tx) => {
    const assigned = await tx.select({ id: categories.id }).from(categoryEntries)
      .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
      .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.registrationId, id)))
      .orderBy(categories.id);
    if (!assigned.length) throw new Error("Inscrição não encontrada neste evento.");
    for (const category of assigned) {
      await tx.execute(sql`SELECT id FROM categories WHERE id = ${category.id} AND event_id = ${eventId} FOR UPDATE`);
    }
    const current = await tx.select({ state: categories.state }).from(categories)
      .where(and(eq(categories.eventId, eventId), inArray(categories.id, assigned.map((item) => item.id))));
    if (current.length !== assigned.length || current.some((item) => item.state !== "open")) {
      throw new Error("A desistência exige que todas as categorias estejam abertas.");
    }
    const [updated] = await tx.update(registrations).set({ state: "withdrawn", version: sql`${registrations.version} + 1` })
      .where(and(eq(registrations.id, id), eq(registrations.eventId, eventId),
        eq(registrations.state, "confirmed"), eq(registrations.weighinState, "pending")))
      .returning({ id: registrations.id });
    if (!updated) throw new Error("A desistência só pode ser registrada antes da pesagem.");
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "registration", entityId: id,
      operation: "withdraw", before: { state: "confirmed" }, after: { state: "withdrawn" }, reason });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/pesagem`);
  revalidatePath(`/eventos/${eventId}/inicio`);
}

export async function requestCancellation(eventId: string, registrationId: string, form: FormData) {
  const { user } = await requireEvent(eventId, ["admin", "credentialing"]);
  const id = uuid.parse(registrationId);
  const input = z.object({
    channel: z.enum(["presencial", "telefone", "email", "online", "outro"]),
    reason: z.string().trim().max(500),
  }).parse({ channel: form.get("channel"), reason: String(form.get("reason") ?? "") });
  const requestId = await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM registrations WHERE id = ${id} AND event_id = ${eventId} FOR UPDATE`);
    const [registration] = await tx.select({ createdAt: registrations.createdAt, state: registrations.state })
      .from(registrations).where(and(eq(registrations.id, id), eq(registrations.eventId, eventId))).limit(1);
    if (!registration) throw new Error("Inscrição não encontrada neste evento.");
    const [pending] = await tx.select({ id: cancellationRequests.id }).from(cancellationRequests)
      .where(and(eq(cancellationRequests.registrationId, id), eq(cancellationRequests.status, "pending"))).limit(1);
    if (pending) throw new Error("Já existe um pedido de cancelamento pendente para esta inscrição.");
    const now = new Date();
    const withinSevenDays = now.getTime() <= registration.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000;
    const [request] = await tx.insert(cancellationRequests).values({ eventId, registrationId: id,
      recordedBy: user.id, requestedAt: now, channel: input.channel, reason: input.reason, withinSevenDays })
      .returning({ id: cancellationRequests.id });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "cancellation_request", entityId: request.id,
      operation: "request", after: { registrationId: id, channel: input.channel, withinSevenDays,
        registrationState: registration.state }, reason: input.reason || null });
    return request.id;
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  redirect(`/eventos/${eventId}/atletas/${id}/cancelamento/${requestId}`);
}

export async function processCancellation(eventId: string, requestId: string, form: FormData) {
  const { user, event } = await requireEvent(eventId, ["admin"]);
  const id = uuid.parse(requestId);
  const resolution = z.string().trim().min(10).max(500).parse(String(form.get("resolution") ?? ""));
  await database().transaction(async (tx) => {
    const [request] = await tx.select({ registrationId: cancellationRequests.registrationId })
      .from(cancellationRequests).where(and(eq(cancellationRequests.id, id), eq(cancellationRequests.eventId, eventId),
        eq(cancellationRequests.status, "pending"))).limit(1);
    if (!request) throw new Error("Pedido pendente não encontrado.");
    const assigned = await tx.select({ id: categories.id }).from(categoryEntries)
      .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
      .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.registrationId, request.registrationId)))
      .orderBy(categories.id);
    if (!assigned.length) throw new Error("Categorias da inscrição não encontradas.");
    for (const category of assigned) {
      await tx.execute(sql`SELECT id FROM categories WHERE id = ${category.id} AND event_id = ${eventId} FOR UPDATE`);
    }
    const current = await tx.select({ state: categories.state }).from(categories)
      .where(and(eq(categories.eventId, eventId), inArray(categories.id, assigned.map((item) => item.id))));
    if (event.status === "closed" || current.length !== assigned.length || current.some((item) => item.state !== "open")) {
      throw new Error("Reabra o evento e todas as categorias antes de efetivar o cancelamento. O pedido permanece registrado.");
    }
    const [registration] = await tx.select({ state: registrations.state, weighinState: registrations.weighinState })
      .from(registrations).where(and(eq(registrations.id, request.registrationId), eq(registrations.eventId, eventId))).limit(1);
    if (!registration || registration.weighinState !== "pending" || !["confirmed", "withdrawn"].includes(registration.state)) {
      throw new Error("Inscrição já passou pela pesagem ou está em outro estado. O pedido permanece registrado para análise.");
    }
    if (registration.state === "confirmed") {
      await tx.update(registrations).set({ state: "withdrawn", version: sql`${registrations.version} + 1` })
        .where(and(eq(registrations.id, request.registrationId), eq(registrations.eventId, eventId)));
    }
    const [processed] = await tx.update(cancellationRequests).set({ status: "processed", processedAt: new Date(),
      processedBy: user.id, resolution }).where(and(eq(cancellationRequests.id, id), eq(cancellationRequests.status, "pending")))
      .returning({ id: cancellationRequests.id });
    if (!processed) throw new Error("Pedido já processado. Atualize a página.");
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "cancellation_request", entityId: id,
      operation: "process", before: { registrationState: registration.state },
      after: { registrationState: "withdrawn", resolution }, reason: resolution });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/pesagem`);
  revalidatePath(`/eventos/${eventId}/inicio`);
}

export async function reinstateRegistration(eventId: string, registrationId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId, ["admin"]);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  if (event.status === "closed") throw new Error("Evento encerrado para alterações.");
  const id = uuid.parse(registrationId);
  const reason = z.string().trim().min(10).max(500).parse(String(form.get("reason") ?? ""));
  await database().transaction(async (tx) => {
    const assigned = await tx.select({ id: categories.id }).from(categoryEntries)
      .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
      .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.registrationId, id)))
      .orderBy(categories.id);
    if (!assigned.length) throw new Error("Inscrição não encontrada neste evento.");
    for (const category of assigned) {
      await tx.execute(sql`SELECT id FROM categories WHERE id = ${category.id} AND event_id = ${eventId} FOR UPDATE`);
    }
    const current = await tx.select({ state: categories.state }).from(categories)
      .where(and(eq(categories.eventId, eventId), inArray(categories.id, assigned.map((item) => item.id))));
    if (current.length !== assigned.length || current.some((item) => item.state !== "open")) {
      throw new Error("A reativação exige que todas as categorias estejam abertas.");
    }
    const [updated] = await tx.update(registrations).set({ state: "confirmed", version: sql`${registrations.version} + 1` })
      .where(and(eq(registrations.id, id), eq(registrations.eventId, eventId),
        eq(registrations.state, "withdrawn"), eq(registrations.weighinState, "pending")))
      .returning({ id: registrations.id });
    if (!updated) throw new Error("Somente uma inscrição retirada antes da pesagem pode ser reativada.");
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "registration", entityId: id,
      operation: "reinstate", before: { state: "withdrawn" }, after: { state: "confirmed" }, reason });
  });
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/pesagem`);
  revalidatePath(`/eventos/${eventId}/inicio`);
}
