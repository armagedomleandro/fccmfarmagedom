"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { database } from "@/db/client";
import { auditLog, categories, categoryEntries, registrations, weighins } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { withinWindow } from "@/lib/dates";

export async function recordWeighin(eventId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId, ["admin", "weighin"]);
  if (event.status === "closed") throw new Error("Evento encerrado para pesagens.");
  const input = z.object({ registrationId: z.uuid(), decision: z.enum(["fit", "rejected", "withdrawn"]),
    weight: z.union([z.literal(""), z.coerce.number().positive().max(500)]),
    height: z.union([z.literal(""), z.coerce.number().positive().max(300)]),
    bib: z.union([z.literal(""), z.coerce.number().int().positive().max(99999)]),
    reason: z.string().trim().max(500) }).parse({ registrationId: form.get("registrationId"),
    decision: form.get("decision"), weight: form.get("weight"), height: form.get("height"),
    bib: form.get("bib") ?? "", reason: form.get("reason") ?? "" });
  if (input.decision === "fit" && input.bib === "") throw new Error("Atleta apto precisa de número.");
  if (input.decision !== "fit" && input.bib !== "") throw new Error("Apenas atleta apto recebe número.");
  if (input.decision !== "withdrawn" && (input.weight === "" || input.height === "")) {
    throw new Error("Informe peso e altura para concluir a pesagem.");
  }
  if (input.decision !== "fit" && input.reason.length < 10) {
    throw new Error("Informe o motivo da reprovação ou desistência (mínimo 10 caracteres).");
  }
  const outside = !withinWindow(new Date(), event.weighinOpensAt, event.weighinClosesAt);
  if (outside && ((!user.isDeveloper && !roles.includes("admin")) || input.reason.length < 10)) {
    throw new Error("Pesagem fora do período. O administrador deve informar a justificativa.");
  }
  if (typeof input.bib === "number" && event.reservedBibStart !== null && event.reservedBibEnd !== null
    && input.bib >= event.reservedBibStart && input.bib <= event.reservedBibEnd) {
    throw new Error("Este número está reservado para contingência em papel.");
  }
  await database().transaction(async (tx) => {
    const assigned = await tx.select({ id: categories.id }).from(categoryEntries)
      .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
      .where(and(eq(categoryEntries.registrationId, input.registrationId), eq(categoryEntries.eventId, eventId)))
      .orderBy(categories.id);
    if (!assigned.length) throw new Error("Inscrição sem categoria neste evento.");
    for (const item of assigned) {
      await tx.execute(sql`SELECT id FROM categories WHERE id = ${item.id} FOR UPDATE`);
    }
    const current = await tx.select({ state: categories.state }).from(categories)
      .where(inArray(categories.id, assigned.map((item) => item.id)));
    if (current.some((item) => item.state === "closed" || item.state === "archived")) {
      throw new Error("Reabra a súmula da categoria antes de alterar a pesagem deste atleta.");
    }
    const [updated] = await tx.update(registrations).set({ weighinState: input.decision,
      bibNumber: typeof input.bib === "number" ? input.bib : null,
      version: sql`${registrations.version} + 1`
    }).where(and(eq(registrations.id, input.registrationId), eq(registrations.eventId, eventId),
      eq(registrations.state, "confirmed"), eq(registrations.weighinState, "pending")))
      .returning({ id: registrations.id });
    if (!updated) throw new Error("Inscrição não encontrada ou pesagem já registrada.");
    await tx.insert(weighins).values({ registrationId: updated.id, operatorId: user.id,
      decision: input.decision, measurements: { weightKg: input.weight || null, heightCm: input.height || null }, reason: input.reason || null });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "registration", entityId: updated.id,
      operation: "weighin", after: { decision: input.decision, bib: input.bib,
        weightKg: input.weight || null, heightCm: input.height || null }, reason: input.reason || null });
  });
  revalidatePath(`/eventos/${eventId}/pesagem`);
  revalidatePath(`/eventos/${eventId}/inicio`);
  revalidatePath(`/eventos/${eventId}/atletas`);
}
