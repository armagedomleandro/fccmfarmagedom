import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import { database } from "@/db/client";
import { categories, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";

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
  return <><p className="eyebrow">Vis�o geral</p><h1>{event.name}</h1><p className="muted">Acompanhe o preparo e a opera��o deste evento.</p>
    <div className="metric-grid"><div><b>{total.value}</b><span>Inscritos confirmados</span></div><div><b>{fit.value}</b><span>Aptos na pesagem</span></div><div><b>{pending.value}</b><span>Aguardando pesagem</span></div><div><b>{categoryCount.value}</b><span>Categorias abertas</span></div></div>
    <div className="quick-links">{(roles.includes("admin") || roles.includes("credentialing")) && <Link href={`/eventos/${eventId}/atletas`}>Gerenciar atletas </Link>}
      {(roles.includes("admin") || roles.includes("weighin")) && <Link href={`/eventos/${eventId}/pesagem`}>Abrir pesagem </Link>}</div></>;
}

