import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, guardianConsents, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { renderRegistrationPdf } from "@/lib/pdf-document";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: {
  params: Promise<{ eventId: string; registrationId: string }>;
}) {
  const { eventId, registrationId } = await params;
  if (!z.uuid().safeParse(eventId).success || !z.uuid().safeParse(registrationId).success) notFound();
  const { event } = await requireEvent(eventId, ["admin", "credentialing", "weighin"]);
  const db = database();
  const [record] = await db.select({ registration: registrations, athlete: athletes })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(registrations.id, registrationId), eq(registrations.eventId, eventId),
      eq(athletes.organizerId, event.organizerId))).limit(1);
  if (!record) notFound();
  const entries = await db.select({ name: categories.name, division: categories.division })
    .from(categoryEntries).innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
    .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.registrationId, registrationId)))
    .orderBy(categories.sortOrder, categories.name);
  const [guardian] = await db.select({ name: guardianConsents.guardianName }).from(guardianConsents)
    .where(and(eq(guardianConsents.eventId, eventId), eq(guardianConsents.athleteId, record.athlete.id))).limit(1);
  const dateTime = (value: Date) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short",
    timeZone: event.timezone }).format(value);
  const bytes = await renderRegistrationPdf({ brand: event.brand, eventName: event.name,
    eventDate: formatDate(event.startsOn, event.timezone), venue: event.venue || "A definir",
    registrationId, athlete: record.athlete.fullName,
    birthDate: formatDate(record.athlete.birthDate, event.timezone),
    trainer: record.registration.trainerName || "Não informado",
    bib: String(record.registration.bibNumber ?? "A definir na pesagem"),
    categories: entries.map((entry) => `${entry.division} — ${entry.name}`),
    createdAt: dateTime(record.registration.createdAt),
    cancellationUntil: dateTime(new Date(record.registration.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000)),
    signed: Boolean(record.registration.signedAt), guardian: guardian?.name });
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="inscricao-${registrationId}.pdf"`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
