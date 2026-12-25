"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { database } from "@/db/client";
import { auditLog, categories, events } from "@/db/schema";
import { requireEvent, requireUser } from "@/lib/access";

const eventInput = z.object({
  name: z.string().trim().min(3).max(160),
  brand: z.enum(["fccmf", "armageddon"]),
  startsOn: z.iso.date().optional(),
});

export async function createEvent(form: FormData) {
  const user = await requireUser();
  if (!user.isDeveloper) throw new Error("Acesso n�o permitido");
  const input = eventInput.parse({
    name: form.get("name"), brand: form.get("brand"),
    startsOn: form.get("startsOn") || undefined,
  });
  await database().insert(events).values({
    organizerId: user.organizerId, name: input.name, brand: input.brand,
    startsOn: input.startsOn ?? null, status: "draft",
  });
  revalidatePath("/eventos");
  redirect("/eventos");
}

function localDateTime(value: FormDataEntryValue | null) {
  if (!value) return null;
  const input = String(value);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) throw new Error("Data e hora inv�lidas.");
  const result = new Date(`${input}:00-03:00`);
  if (Number.isNaN(result.getTime())) throw new Error("Data e hora inv�lidas.");
  return result;
}

export async function updateEvent(eventId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso n�o permitido");
  const input = z.object({ name: z.string().trim().min(3).max(160), startsOn: z.union([z.iso.date(), z.literal("")]),
    venue: z.string().trim().max(200), status: z.enum(["draft", "open", "closed"]) })
    .parse(Object.fromEntries(["name", "startsOn", "venue", "status"].map((key) => [key, String(form.get(key) ?? "")])));
  const opens = localDateTime(form.get("registrationOpensAt"));
  const closes = localDateTime(form.get("registrationClosesAt"));
  const weighinOpens = localDateTime(form.get("weighinOpensAt"));
  const weighinCloses = localDateTime(form.get("weighinClosesAt"));
  if ((opens && closes && opens >= closes) || (weighinOpens && weighinCloses && weighinOpens >= weighinCloses)) {
    throw new Error("O in�cio precisa ser anterior ao encerramento.");
  }
  if (input.status === "open" && (!input.startsOn || !opens || !closes || !weighinOpens || !weighinCloses)) {
    throw new Error("Defina a data e as duas janelas antes de abrir o evento.");
  }
  const after = { name: input.name, startsOn: input.startsOn || null, venue: input.venue || null,
    status: input.status, registrationOpensAt: opens, registrationClosesAt: closes,
    weighinOpensAt: weighinOpens, weighinClosesAt: weighinCloses };
  await database().transaction(async (tx) => {
    await tx.update(events).set(after).where(eq(events.id, eventId));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "event", entityId: eventId,
      operation: "update", before: { name: event.name, status: event.status }, after });
  });
  revalidatePath(`/eventos/${eventId}/config`);
  revalidatePath("/eventos");
}

export async function createCategory(eventId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso n�o permitido");
  if (event.status === "closed") throw new Error("Evento encerrado para altera��es.");
  const input = z.object({ name: z.string().trim().min(2).max(120), division: z.string().trim().min(2).max(80) })
    .parse({ name: form.get("name"), division: form.get("division") });
  await database().transaction(async (tx) => {
    const [category] = await tx.insert(categories).values({ eventId, ...input }).returning({ id: categories.id });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "category", entityId: category.id,
      operation: "create", after: input });
  });
  revalidatePath(`/eventos/${eventId}/config`);
  revalidatePath(`/eventos/${eventId}/atletas`);
}

export async function updateCategory(eventId: string, categoryId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso n�o permitido");
  if (event.status === "closed") throw new Error("Evento encerrado para altera��es.");
  const input = z.object({ name: z.string().trim().min(2).max(120),
    division: z.string().trim().min(2).max(80), sortOrder: z.coerce.number().int().min(0).max(9999) })
    .parse({ name: form.get("name"), division: form.get("division"), sortOrder: form.get("sortOrder") });
  await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select().from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category) throw new Error("Categoria n�o encontrada.");
    if (category.state !== "open") throw new Error("Somente uma categoria aberta pode ser editada.");
    const before = { name: category.name, division: category.division, sortOrder: category.sortOrder };
    if (Object.entries(input).every(([key, value]) => before[key as keyof typeof before] === value)) return;
    await tx.update(categories).set({ ...input, ruleVersion: sql`${categories.ruleVersion} + 1` })
      .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId)));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "category", entityId: categoryId,
      operation: "update", before, after: input });
  });
  revalidatePath(`/eventos/${eventId}/config`);
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/sumulas`);
  revalidatePath(`/eventos/${eventId}/julgamento`);
}

export async function archiveCategory(eventId: string, categoryId: string) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso n�o permitido");
  if (event.status === "closed") throw new Error("Evento encerrado para altera��es.");
  await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select().from(categories).where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category) throw new Error("Categoria n�o encontrada.");
    if (category.state === "closed") throw new Error("Reabra a s�mula antes de arquivar a categoria.");
    await tx.update(categories).set({ state: "archived" }).where(eq(categories.id, categoryId));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "category", entityId: categoryId,
      operation: "archive", before: { state: category.state }, after: { state: "archived" } });
  });
  revalidatePath(`/eventos/${eventId}/config`);
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/sumulas`);
}

export async function restoreCategory(eventId: string, categoryId: string) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso n�o permitido");
  if (event.status === "closed") throw new Error("Evento encerrado para altera��es.");
  await database().transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM categories WHERE id = ${categoryId} AND event_id = ${eventId} FOR UPDATE`);
    const [category] = await tx.select().from(categories)
      .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
    if (!category || category.state !== "archived") throw new Error("Categoria arquivada n�o encontrada.");
    await tx.update(categories).set({ state: "open" }).where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId)));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "category", entityId: categoryId,
      operation: "restore", before: { state: "archived" }, after: { state: "open" } });
  });
  revalidatePath(`/eventos/${eventId}/config`);
  revalidatePath(`/eventos/${eventId}/atletas`);
  revalidatePath(`/eventos/${eventId}/sumulas`);
}

