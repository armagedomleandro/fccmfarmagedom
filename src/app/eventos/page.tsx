import { and, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import Image from "next/image";
import { database } from "@/db/client";
import { eventRoles, events } from "@/db/schema";
import { requireUser } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { logout } from "@/modules/auth/actions";
import { createEvent } from "@/modules/events/actions";

export default async function EventsPage() {
  const user = await requireUser();
  const db = database();
  const allowedIds = user.isDeveloper ? null : (await db.select({ id: eventRoles.eventId }).from(eventRoles)
    .where(and(eq(eventRoles.userId, user.id), eq(eventRoles.active, true)))).map((r) => r.id);
  const rows = user.isDeveloper
    ? await db.select().from(events)
    : allowedIds?.length ? await db.select().from(events).where(and(eq(events.organizerId, user.organizerId), inArray(events.id, allowedIds))) : [];
  return <main className="app-shell">
    <header className="topbar"><Link className="mini-brand" href="/eventos"><Image src="/assets/fccmf.png" width={744} height={296} alt="FCCMF" /><Image src="/assets/armageddon.png" width={877} height={298} alt="Armageddon" /></Link>
      <div className="topbar-user"><span>{user.displayName}</span><Link className="text-button" href="/conta">Minha conta</Link><form action={logout}><button className="text-button">Sair</button></form></div></header>
    <div className="content"><p className="eyebrow">Painel de eventos</p><h1>Escolha um campeonato</h1><p className="muted">Você verá apenas os eventos para os quais tem acesso.</p>
      {rows.length ? <div className="event-grid">{rows.map((event) => <Link className={`event-card ${event.brand}`} key={event.id} href={`/eventos/${event.id}/inicio`}>
        <span className="event-status">{event.status === "draft" ? "Em preparação" : event.status === "open" ? "Aberto" : "Encerrado"}</span>
        <h2>{event.name}</h2><p>{formatDate(event.startsOn, event.timezone)}</p><span className="event-link">Abrir evento →</span>
      </Link>)}</div> : <div className="empty-state">Nenhum evento disponível para sua conta.</div>}
      {user.isDeveloper && <section className="setup-card"><h2>Criar evento</h2><p className="muted">A data pode ser definida mais tarde. Cada edição terá inscrições, categorias e números próprios.</p>
        <form action={createEvent} className="event-form"><label>Nome do evento<input name="name" minLength={3} maxLength={160} required placeholder="Ex.: 33º Estreantes Cearense" /></label>
          <label>Organização<select name="brand"><option value="fccmf">FCCMF</option><option value="armageddon">Armageddon</option></select></label>
          <label>Data do evento<input name="startsOn" type="date" /></label><button type="submit">Criar evento</button></form></section>}
    </div>
  </main>;
}
