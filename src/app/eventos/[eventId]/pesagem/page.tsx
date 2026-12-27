import { and, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { database } from "@/db/client";
import { athletes, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { WeighinForm } from "./weighin-form";

export default async function WeighinPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, roles } = await requireEvent(eventId, ["admin", "weighin"]);
  const db = database();
  const queue = await db.select({ registrationId: registrations.id, name: athletes.fullName,
    birthDate: athletes.birthDate, signedAt: registrations.signedAt })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"),
      eq(registrations.weighinState, "pending"))).orderBy(athletes.fullName);
  const completed = await db.select({ id: registrations.id, name: athletes.fullName,
    bib: registrations.bibNumber, decision: registrations.weighinState })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"),
      ne(registrations.weighinState, "pending"))).orderBy(athletes.fullName).limit(200);
  return <><p className="eyebrow">Pesagem</p><h1>Fila de atletas</h1><p className="muted">Confira identidade, medidas e categorias manualmente antes da decisão. O número é único neste evento.</p>
    <p className="muted">{queue.length} atleta(s) aguardando pesagem.</p>
    {queue.map((item) => <section className="panel" key={item.registrationId}><h2>{item.name}</h2><p className="muted">Nascimento: {item.birthDate}</p>
      {item.signedAt ? <WeighinForm eventId={eventId} registrationId={item.registrationId}
        canReconcile={roles.includes("admin")}
        paperRange={event.reservedBibStart !== null && event.reservedBibEnd !== null
          ? `${event.reservedBibStart}–${event.reservedBibEnd}` : null} /> :
        <p className="muted">Ficha assinada pendente. <Link className="text-button" href={`/eventos/${eventId}/atletas`}>Conferir no credenciamento</Link></p>}</section>)}
    {!queue.length && <div className="empty-state">Nenhum atleta pendente de pesagem.</div>}
    <section className="panel"><h2>Resultados registrados</h2><p className="muted">Confira os números e decisões após cada registro. Exibindo até 200 atletas.</p>
      {completed.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>Nº</th><th>Atleta</th><th>Decisão</th></tr></thead><tbody>
        {completed.map((item) => <tr key={item.id}><td>{item.bib ?? "—"}</td><td>{item.name}</td>
          <td>{item.decision === "fit" ? "Apto" : item.decision === "rejected" ? "Reprovado" : "Desistente"}</td></tr>)}</tbody></table></div>
        : <p className="muted">Nenhuma pesagem registrada ainda.</p>}</section></>;
}
