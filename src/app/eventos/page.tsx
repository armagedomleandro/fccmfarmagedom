import { and, eq, inArray } from "drizzle-orm";
import Link from "next/link";
import { RiArrowRightLine, RiCalendarLine, RiFolderOpenLine, RiTrophyLine } from "@remixicon/react";
import { database } from "@/db/client";
import { eventRoles, events } from "@/db/schema";
import { requireUser } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { createEvent } from "@/modules/events/actions";
import { AppTopbar } from "@/components/app/app-topbar";
import { PageHeader } from "@/components/ui/page-header";
import { Field, SelectField } from "@/components/ui/form";
import { cx } from "@/utils/cx";
import { CreateEventSubmit } from "./create-event-submit";

const brandOptions = [
  { value: "fccmf", label: "FCCMF" },
  { value: "armageddon", label: "Armageddon" },
];

function statusOf(status: string) {
  if (status === "draft") return { label: "Em preparação", tone: "is-warn" };
  if (status === "open") return { label: "Aberto", tone: "is-ok" };
  return { label: "Encerrado", tone: "is-info" };
}

export default async function EventsPage() {
  const user = await requireUser();
  const db = database();
  const allowedIds = user.isDeveloper ? null : (await db.select({ id: eventRoles.eventId }).from(eventRoles)
    .where(and(eq(eventRoles.userId, user.id), eq(eventRoles.active, true)))).map((r) => r.id);
  const rows = user.isDeveloper
    ? await db.select().from(events)
    : allowedIds?.length ? await db.select().from(events).where(and(eq(events.organizerId, user.organizerId), inArray(events.id, allowedIds))) : [];
  return (
    <main className="min-h-dvh bg-background-full">
      <AppTopbar displayName={user.displayName} />
      <div className="app-page">
        <PageHeader
          eyebrow="Painel de eventos"
          title="Escolha um campeonato"
          subtitle="Você verá apenas os eventos para os quais tem acesso."
        />
        {rows.length ? (
          <div className="card-grid">
            {rows.map((event) => {
              const status = statusOf(event.status);
              const isArmageddon = event.brand === "armageddon";
              return (
                <Link className={cx("event-card", `brand-${isArmageddon ? "armageddon" : "fccmf"}`)} key={event.id} href={`/eventos/${event.id}/inicio`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-caption-1-semibold tracking-[0.1em] text-text-tertiary uppercase">
                      <RiTrophyLine className="size-3.5" aria-hidden />
                      {isArmageddon ? "Armageddon" : "FCCMF"}
                    </span>
                    <span className={cx("status-pill", status.tone)}>
                      <span className="status-dot" aria-hidden />
                      {status.label}
                    </span>
                  </div>
                  <div className="event-card-body">
                    <h2 className="event-card-title">{event.name}</h2>
                    <p className="event-card-meta">
                      <RiCalendarLine className="size-4 shrink-0" aria-hidden />
                      {formatDate(event.startsOn, event.timezone)}
                    </p>
                  </div>
                  <div className="event-card-foot">
                    <span className="muted">{event.venue || "Local a confirmar"}</span>
                    <span className="event-card-cta">
                      Abrir evento
                      <RiArrowRightLine className="size-4" aria-hidden />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <RiFolderOpenLine aria-hidden />
            <strong>Nenhum evento disponível para sua conta.</strong>
            <span>Peça à organização para liberar o seu acesso a um campeonato.</span>
          </div>
        )}
        {user.isDeveloper && (
          <section className="panel mt-5">
            <div className="panel-head">
              <h2 className="panel-title">Criar evento</h2>
            </div>
            <p className="panel-desc">
              A data pode ser definida mais tarde. Cada edição terá inscrições, categorias e números próprios.
            </p>
            <form action={createEvent} className="form-grid cols-3">
              <Field label="Nome do evento" name="name" minLength={3} maxLength={160} required placeholder="Ex.: 33º Estreantes Cearense" />
              <SelectField label="Organização" name="brand" options={brandOptions} defaultValue="fccmf" required />
              <Field label="Data do evento" name="startsOn" type="date" />
              <div className="form-actions">
                <CreateEventSubmit />
              </div>
            </form>
          </section>
        )}
      </div>
    </main>
  );
}
