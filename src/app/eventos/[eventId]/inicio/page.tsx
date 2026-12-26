import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import { database } from "@/db/client";
import { categories, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";

function formatMoment(value: Date | null, timezone: string) {
  return value ? new Intl.DateTimeFormat("pt-BR", { timeZone: timezone,
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(value) : "A definir";
}

function windowStatus(opens: Date | null, closes: Date | null, eventStatus: string) {
  if (eventStatus === "closed") return "Evento encerrado";
  if (eventStatus === "draft") return "Em preparação";
  if (!opens || !closes) return "Prazo a definir";
  const now = Date.now();
  return now < opens.getTime() ? "Aguardando abertura" : now > closes.getTime() ? "Encerrado" : "Aberto agora";
}

export default async function EventHome({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, roles } = await requireEvent(eventId);
  const db = database();
  const [[total], [fit], [pending], [categoryCount]] = await Promise.all([
    db.select({ value: count() }).from(registrations).where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"))),
    db.select({ value: count() }).from(registrations).where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"), eq(registrations.weighinState, "fit"))),
    db.select({ value: count() }).from(registrations).where(and(eq(registrations.eventId, eventId), eq(registrations.state, "confirmed"), eq(registrations.weighinState, "pending"))),
    db.select({ value: count() }).from(categories).where(and(eq(categories.eventId, eventId), eq(categories.state, "open"))),
  ]);
  return <><p className="eyebrow">Visão geral</p><h1>{event.name}</h1><p className="muted">Acompanhe o preparo e a operação deste evento.</p>
    <div className="metric-grid"><div><b>{total.value}</b><span>Inscritos confirmados</span></div><div><b>{fit.value}</b><span>Aptos na pesagem</span></div><div><b>{pending.value}</b><span>Aguardando pesagem</span></div><div><b>{categoryCount.value}</b><span>Categorias abertas</span></div></div>
    <section className="panel"><h2>Prazos do campeonato</h2><div className="schedule-grid">
      <div><strong>Inscrições</strong><span>{windowStatus(event.registrationOpensAt, event.registrationClosesAt, event.status)}</span>
        <p>{formatMoment(event.registrationOpensAt, event.timezone)} até {formatMoment(event.registrationClosesAt, event.timezone)}</p></div>
      <div><strong>Pesagem</strong><span>{windowStatus(event.weighinOpensAt, event.weighinClosesAt, event.status)}</span>
        <p>{formatMoment(event.weighinOpensAt, event.timezone)} até {formatMoment(event.weighinClosesAt, event.timezone)}</p></div>
    </div><p className="muted">Horários no fuso de Fortaleza.</p>
      {roles.includes("admin") && <Link className="text-button" href={`/eventos/${eventId}/config`}>Configurar datas e prazos →</Link>}</section>
    <div className="quick-links">{(roles.includes("admin") || roles.includes("credentialing")) && <Link href={`/eventos/${eventId}/atletas`}>Gerenciar atletas →</Link>}
      {(roles.includes("admin") || roles.includes("weighin")) && <Link href={`/eventos/${eventId}/pesagem`}>Abrir pesagem →</Link>}</div></>;
}
