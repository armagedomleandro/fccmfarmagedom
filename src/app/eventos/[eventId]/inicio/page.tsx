import { and, count, eq } from "drizzle-orm";
import Link from "next/link";
import {
  RiArrowRightLine,
  RiCalendarEventLine,
  RiFileList3Line,
  RiFileTextLine,
  RiGroupLine,
  RiHourglassLine,
  RiScales3Line,
  RiSettings3Line,
  RiStackLine,
} from "@remixicon/react";
import { database } from "@/db/client";
import { categories, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { PageHeader } from "@/components/ui/page-header";
import { cx } from "@/utils/cx";

function formatMoment(value: Date | null, timezone: string) {
  return value ? new Intl.DateTimeFormat("pt-BR", { timeZone: timezone,
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(value) : "A definir";
}

function windowStatus(opens: Date | null, closes: Date | null, eventStatus: string) {
  if (eventStatus === "closed") return { label: "Evento encerrado", tone: "is-info" };
  if (eventStatus === "draft") return { label: "Em preparação", tone: "is-warn" };
  if (!opens || !closes) return { label: "Prazo a definir", tone: "" };
  const now = Date.now();
  if (now < opens.getTime()) return { label: "Aguardando abertura", tone: "is-warn" };
  if (now > closes.getTime()) return { label: "Encerrado", tone: "is-info" };
  return { label: "Aberto agora", tone: "is-ok" };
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
  const isAdmin = roles.includes("admin");
  const canAthletes = isAdmin || roles.includes("credentialing") || roles.includes("weighin");
  const canWeighin = isAdmin || roles.includes("weighin");
  const canSheets = isAdmin || roles.includes("coordination") || roles.includes("judge");
  const registrationWindow = windowStatus(event.registrationOpensAt, event.registrationClosesAt, event.status);
  const weighinWindow = windowStatus(event.weighinOpensAt, event.weighinClosesAt, event.status);

  return (
    <>
      <PageHeader eyebrow="Visão geral" title={event.name} subtitle="Acompanhe o preparo e a operação deste evento." />

      <div className="stat-grid">
        <article className="stat-card is-accent">
          <div className="stat-top">
            <span className="stat-label">Inscritos confirmados</span>
            <span className="stat-icon"><RiGroupLine aria-hidden /></span>
          </div>
          <span className="stat-value">{total.value}</span>
          <span className="stat-hint">Inscrições confirmadas no evento</span>
        </article>
        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Aptos na pesagem</span>
            <span className="stat-icon"><RiScales3Line aria-hidden /></span>
          </div>
          <span className="stat-value">{fit.value}</span>
          <span className="stat-hint">Liberados para as categorias</span>
        </article>
        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Aguardando pesagem</span>
            <span className="stat-icon"><RiHourglassLine aria-hidden /></span>
          </div>
          <span className="stat-value">{pending.value}</span>
          <span className="stat-hint">Confirmados ainda sem decisão</span>
        </article>
        <article className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Categorias abertas</span>
            <span className="stat-icon"><RiStackLine aria-hidden /></span>
          </div>
          <span className="stat-value">{categoryCount.value}</span>
          <span className="stat-hint">Disponíveis para julgamento</span>
        </article>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Prazos do campeonato</h2>
            <span className="status-pill">
              <span className="status-dot" aria-hidden />
              Horário de Fortaleza
            </span>
          </div>
          <div className="schedule-grid">
            <div className="schedule-block">
              <div className="schedule-block-head">
                <strong><RiFileTextLine aria-hidden />Inscrições</strong>
                <span className={cx("status-pill", registrationWindow.tone)}>
                  <span className="status-dot" aria-hidden />
                  {registrationWindow.label}
                </span>
              </div>
              <p>
                {formatMoment(event.registrationOpensAt, event.timezone)} até {formatMoment(event.registrationClosesAt, event.timezone)}
              </p>
            </div>
            <div className="schedule-block">
              <div className="schedule-block-head">
                <strong><RiScales3Line aria-hidden />Pesagem</strong>
                <span className={cx("status-pill", weighinWindow.tone)}>
                  <span className="status-dot" aria-hidden />
                  {weighinWindow.label}
                </span>
              </div>
              <p>
                {formatMoment(event.weighinOpensAt, event.timezone)} até {formatMoment(event.weighinClosesAt, event.timezone)}
              </p>
            </div>
          </div>
          <p className="muted mt-3 m-0">
            {event.venue ? `Local: ${event.venue}. ` : ""}Sem prazo cadastrado, a inscrição e a pesagem ficam fechadas.
          </p>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">Acesso rápido</h2>
          </div>
          <div className="quick-grid">
            {canAthletes && (
              <Link className="quick-card" href={`/eventos/${eventId}/atletas`}>
                <span className="quick-card-icon"><RiGroupLine aria-hidden /></span>
                <span className="quick-card-copy">
                  <strong>Gerenciar atletas</strong>
                  <span>Inscrições, fichas e cancelamentos</span>
                </span>
                <RiArrowRightLine aria-hidden />
              </Link>
            )}
            {canWeighin && (
              <Link className="quick-card" href={`/eventos/${eventId}/pesagem`}>
                <span className="quick-card-icon"><RiScales3Line aria-hidden /></span>
                <span className="quick-card-copy">
                  <strong>Abrir pesagem</strong>
                  <span>Fila, números e decisões</span>
                </span>
                <RiArrowRightLine aria-hidden />
              </Link>
            )}
            {canSheets && (
              <Link className="quick-card" href={`/eventos/${eventId}/sumulas`}>
                <span className="quick-card-icon"><RiFileList3Line aria-hidden /></span>
                <span className="quick-card-copy">
                  <strong>Súmulas</strong>
                  <span>Prévia, versões e PDF por categoria</span>
                </span>
                <RiArrowRightLine aria-hidden />
              </Link>
            )}
            {isAdmin && (
              <Link className="quick-card" href={`/eventos/${eventId}/config`}>
                <span className="quick-card-icon"><RiCalendarEventLine aria-hidden /></span>
                <span className="quick-card-copy">
                  <strong>Configurar datas e prazos</strong>
                  <span>Categorias, equipe e contingência</span>
                </span>
                <RiArrowRightLine aria-hidden />
              </Link>
            )}
            {!isAdmin && !canAthletes && !canSheets && (
              <Link className="quick-card" href="/conta">
                <span className="quick-card-icon"><RiSettings3Line aria-hidden /></span>
                <span className="quick-card-copy">
                  <strong>Minha conta</strong>
                  <span>Alterar senha de acesso</span>
                </span>
                <RiArrowRightLine aria-hidden />
              </Link>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
