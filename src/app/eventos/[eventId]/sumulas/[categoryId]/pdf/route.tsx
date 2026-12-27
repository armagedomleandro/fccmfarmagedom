import { createHash } from "node:crypto";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, registrations, sheetVersions } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { canonicalJson } from "@/lib/canonical-json";
import { formatDate } from "@/lib/dates";
import { renderSheetPdf } from "@/lib/pdf-document";
import type { SheetSnapshot } from "@/modules/sheets/actions";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: {
  params: Promise<{ eventId: string; categoryId: string }>;
}) {
  const { eventId, categoryId } = await params;
  if (!z.uuid().safeParse(eventId).success || !z.uuid().safeParse(categoryId).success) notFound();
  const { event } = await requireEvent(eventId, ["admin", "judge", "coordination"]);
  const db = database();
  const [category] = await db.select().from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
  if (!category) notFound();
  const requested = new URL(request.url).searchParams.get("version");
  const versionNumber = requested === null ? null : Number(requested);
  if (requested !== null && (!/^[1-9]\d*$/.test(requested) || !Number.isSafeInteger(versionNumber))) notFound();
  const versions = await db.select().from(sheetVersions)
    .where(and(eq(sheetVersions.eventId, eventId), eq(sheetVersions.categoryId, categoryId)))
    .orderBy(desc(sheetVersions.version));
  const selected = requested !== null ? versions.find((item) => item.version === versionNumber) :
    category.state === "closed" ? versions[0] : undefined;
  if ((requested !== null || category.state === "closed") && !selected) notFound();
  const snapshot = selected?.snapshot as SheetSnapshot | undefined;
  if (selected && (!snapshot || !Array.isArray(snapshot.rows) ||
    createHash("sha256").update(canonicalJson(snapshot)).digest("hex") !== selected.contentHash)) {
    throw new Error("A versão da súmula não passou na verificação de integridade.");
  }
  const liveRows = snapshot ? [] : await db.select({ bib: registrations.bibNumber,
    name: athletes.fullName, trainerName: registrations.trainerName }).from(categoryEntries)
    .innerJoin(registrations, eq(registrations.id, categoryEntries.registrationId))
    .innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.categoryId, categoryId),
      eq(registrations.state, "confirmed"), eq(registrations.weighinState, "fit"), isNotNull(registrations.bibNumber)))
    .orderBy(registrations.bibNumber);
  const rows = snapshot?.rows ?? liveRows.map((row) => ({ bib: row.bib!, name: row.name,
    trainerName: row.trainerName ?? "", points: "" }));
  const printableEvent = snapshot?.event ?? event;
  const printableCategory = snapshot?.category ?? category;
  const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short",
    timeZone: printableEvent.timezone }).format(new Date(snapshot?.generatedAt ?? Date.now()));
  const bytes = await renderSheetPdf({ brand: event.brand, eventName: printableEvent.name,
    eventDate: formatDate(printableEvent.startsOn, printableEvent.timezone),
    category: `${printableCategory.division} — ${printableCategory.name}`,
    version: selected?.version, contentHash: selected?.contentHash, generatedAt: dateTime, rows });
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="sumula-${categoryId}${selected ? `-v${selected.version}` : "-previa"}.pdf"`,
    "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
