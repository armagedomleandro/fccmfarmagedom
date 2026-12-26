import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";

function cell(value: string | number | null) {
  const raw = String(value ?? "");
  // Spreadsheet programs may execute cells beginning with these characters as formulas.
  const safe = /^[\s]*[=+\-@]/u.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  if (!z.uuid().safeParse(eventId).success) notFound();
  await requireEvent(eventId, ["admin", "credentialing", "weighin"]);
  const rows = await database().select({ bib: registrations.bibNumber, name: athletes.fullName,
    birthDate: athletes.birthDate, trainer: registrations.trainerName, registration: registrations.state,
    weighin: registrations.weighinState, division: categories.division, category: categories.name })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .innerJoin(categoryEntries, and(eq(categoryEntries.registrationId, registrations.id), eq(categoryEntries.eventId, eventId)))
    .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
    .where(eq(registrations.eventId, eventId))
    .orderBy(athletes.fullName, categories.division, categories.sortOrder);
  const headers = ["Número", "Atleta", "Nascimento", "Divisão", "Categoria", "Treinador", "Inscrição", "Pesagem"];
  const registrationLabel = { draft: "Rascunho", confirmed: "Confirmada", awaiting_weighin: "Aguardando pesagem", withdrawn: "Desistência" };
  const weighinLabel = { pending: "Pendente", fit: "Apto", rejected: "Reprovado", withdrawn: "Desistente" };
  const lines = [headers.map(cell).join(","), ...rows.map((row) => [row.bib, row.name, row.birthDate,
    row.division, row.category, row.trainer, registrationLabel[row.registration], weighinLabel[row.weighin]]
    .map(cell).join(","))];
  return new Response(`\uFEFF${lines.join("\r\n")}\r\n`, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="inscritos-${eventId}.csv"`,
    "Cache-Control": "private, no-store",
  } });
}
