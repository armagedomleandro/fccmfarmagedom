import { and, eq } from "drizzle-orm";
import { RiArrowLeftLine } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { ButtonLink } from "@/components/base/buttons/button";
import { PrintButton } from "@/app/eventos/[eventId]/sumulas/[categoryId]/print-button";

export default async function ContingencyPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event } = await requireEvent(eventId, ["admin", "credentialing", "weighin"]);
  const rows = await database().select({ id: registrations.id, name: athletes.fullName,
    bib: registrations.bibNumber, signedAt: registrations.signedAt, weighin: registrations.weighinState,
    category: categories.name, division: categories.division })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .innerJoin(categoryEntries, eq(categoryEntries.registrationId, registrations.id))
    .innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
    .where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"),
      eq(categoryEntries.eventId, eventId), eq(categories.eventId, eventId)))
    .orderBy(athletes.fullName, categories.sortOrder, categories.name);
  const roster = new Map<string, { name: string; bib: number | null; signed: boolean; weighin: string; categories: string[] }>();
  for (const row of rows) {
    const item = roster.get(row.id) ?? { name: row.name, bib: row.bib,
      signed: Boolean(row.signedAt), weighin: row.weighin, categories: [] };
    item.categories.push(`${row.division} — ${row.category}`);
    roster.set(row.id, item);
  }
  const generated = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short",
    timeZone: event.timezone }).format(new Date());
  return <>
    <div className="registration-print-actions sheet-actions">
      <ButtonLink
        href={`/eventos/${eventId}/inicio`}
        variant="ghost"
        leadingIcon={RiArrowLeftLine}
        className="h-11 rounded-xl px-3"
      >
        Voltar ao evento
      </ButtonLink>
      <div className="sheet-actions-group">
        <PrintButton />
      </div>
    </div>
    <article className="contingency-paper">
      <h1>Controle de contingência — {event.name}</h1>
      <p>Evento: {formatDate(event.startsOn, event.timezone)} · Gerado em: {generated} · Atletas: {roster.size}</p>
      <p>Números exclusivos para fichas em papel: {event.reservedBibStart !== null && event.reservedBibEnd !== null
        ? `${event.reservedBibStart} a ${event.reservedBibEnd}` : "não configurados — não atribua número em papel"}.</p>
      <p>Use apenas se o sistema estiver indisponível. Confirme identidade e ficha assinada. Guarde o original
        e peça ao administrador para conciliar cada pesagem no sistema com a referência da ficha; confira números duplicados.</p>
      <table><thead><tr><th>Atleta / categorias</th><th>Assinatura</th><th>Nº</th><th>Peso / altura</th><th>Decisão / motivo</th><th>Operador / hora</th></tr></thead>
        <tbody>{Array.from(roster.entries()).map(([id, item]) => <tr key={id}>
          <td><strong>{item.name}</strong><br />{item.categories.join("; ")}<br /><small>{id.slice(0, 8)}</small></td>
          <td>{item.signed ? "Conferida" : "Pendente"}</td>
          <td>{item.bib ?? "______"}</td><td>____ kg<br />____ cm</td><td>{item.weighin === "pending" ? "________________" : item.weighin}<br />________________</td><td>________________<br />____:____</td>
        </tr>)}</tbody></table>
      {!roster.size && <p>Nenhuma inscrição confirmada. Imprima novamente depois do credenciamento.</p>}
      <p>Responsável pela contingência: ____________________________________ Data: ____/____/________</p>
      <footer>Documento de uso interno. Proteja os dados dos atletas e guarde as fichas assinadas.</footer>
    </article>
  </>;
}
