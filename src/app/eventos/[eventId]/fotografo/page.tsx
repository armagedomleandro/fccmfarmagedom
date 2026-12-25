import { and, eq, ilike, or } from "drizzle-orm";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";

export default async function PhotographerPage({ params, searchParams }: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { eventId } = await params;
  const { q = "" } = await searchParams;
  await requireEvent(eventId, ["admin", "photographer"]);
  const term = q.trim().slice(0, 80);
  const db = database();
  const rows = term ? await db.select({ bib: registrations.bibNumber, name: athletes.fullName,
    category: categories.name, division: categories.division, order: categoryEntries.stageOrder })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .innerJoin(categoryEntries, eq(categoryEntries.registrationId, registrations.id))
    .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
    .where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"),
      eq(registrations.weighinState, "fit"),
      or(/^\d+$/.test(term) ? eq(registrations.bibNumber, Number(term)) : undefined,
        ilike(athletes.fullName, `%${term}%`))))
    .orderBy(registrations.bibNumber, categories.sortOrder).limit(100) : [];
  return <><p className="eyebrow">Fotógrafo</p><h1>Encontre o atleta</h1><p className="muted">Busca apenas por número ou nome. Os resultados exibem os dados necessários para identificar o atleta no palco.</p>
    <form className="search-form"><input name="q" defaultValue={term} placeholder="Número ou nome" aria-label="Número ou nome" /><button>Buscar</button></form>
    {rows.map((row, i) => <div className="photo-result" key={`${row.bib}-${row.category}-${i}`}><b>#{row.bib}</b><div><strong>{row.name}</strong><span>{row.division} · {row.category}{row.order ? ` · Ordem ${row.order}` : ""}</span></div></div>)}
    {term && !rows.length && <div className="empty-state">Nenhum atleta apto encontrado.</div>}</>;
}
