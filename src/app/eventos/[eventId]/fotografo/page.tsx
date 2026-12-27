import { and, eq, ilike, or } from "drizzle-orm";
import { RiCameraLine, RiSearchLine } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { Button } from "@/components/base/buttons/button";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/form";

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
  return (
    <>
      <PageHeader
        eyebrow="Fotógrafo"
        title="Encontre o atleta"
        subtitle="Busca apenas por número ou nome. Os resultados exibem os dados necessários para identificar o atleta no palco."
      />
      <form className="search-bar mb-4" role="search">
        <Field
          name="q"
          type="search"
          defaultValue={term}
          placeholder="Número ou nome"
          aria-label="Número ou nome"
          leadingIcon={RiSearchLine}
        />
        <Button type="submit" leadingIcon={RiSearchLine} className="h-11 shrink-0 rounded-xl px-4">
          Buscar
        </Button>
      </form>
      {rows.length > 0 && (
        <div className="grid gap-2.5 md:grid-cols-2">
          {rows.map((row, index) => (
            <div className="photo-result" key={`${row.bib}-${row.category}-${index}`}>
              <span className="photo-result-bib">#{row.bib ?? "—"}</span>
              <div className="photo-result-copy">
                <strong>{row.name}</strong>
                <span>
                  {row.division} · {row.category}
                  {row.order ? ` · Ordem ${row.order}` : ""}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      {term && !rows.length && (
        <div className="empty-state">
          <RiCameraLine aria-hidden />
          <strong>Nenhum atleta apto encontrado.</strong>
          <span>Confira o número ou tente parte do nome. Só aparecem atletas confirmados e aptos na pesagem.</span>
        </div>
      )}
      {!term && (
        <div className="empty-state">
          <RiCameraLine aria-hidden />
          <strong>Digite um número ou nome para localizar o atleta.</strong>
          <span>Ex.: 12 ou o primeiro nome do atleta.</span>
        </div>
      )}
    </>
  );
}
