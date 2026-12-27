import { and, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { RiCalendarLine, RiCheckboxCircleLine, RiScales3Line } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { withinWindow } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page-header";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";
import { WeighinForm } from "./weighin-form";

const decisionLabels: Record<string, { label: string; tone: StatusTone }> = {
  fit: { label: "Apto", tone: "is-ok" },
  rejected: { label: "Reprovado", tone: "is-danger" },
  withdrawn: { label: "Desistente", tone: "is-info" },
};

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
  const weighinOpen = event.status === "open" && withinWindow(new Date(), event.weighinOpensAt, event.weighinClosesAt);
  const canWeigh = event.status === "open" && (weighinOpen || roles.includes("admin"));
  const paperRange = event.reservedBibStart !== null && event.reservedBibEnd !== null
    ? `${event.reservedBibStart}–${event.reservedBibEnd}` : null;

  return (
    <>
      <PageHeader
        eyebrow="Pesagem"
        title="Fila de atletas"
        subtitle="Confira identidade, medidas e categorias manualmente antes da decisão. O número é único neste evento."
        actions={<StatusPill tone="is-accent">{queue.length} atleta(s) aguardando pesagem</StatusPill>}
      />

      {!weighinOpen && (
        <p className="form-notice is-warn" role="status">
          <span>
            {event.status !== "open"
              ? "Evento em preparação ou encerrado: pesagem bloqueada."
              : roles.includes("admin")
                ? "Fora do prazo: cada pesagem precisa de justificativa administrativa."
                : "Pesagem fora do prazo para a equipe."}
          </span>
        </p>
      )}

      {queue.length ? (
        <div className="queue-grid">
          {queue.map((item, index) => (
            <section className="panel queue-card" key={item.registrationId}>
              <div className="queue-card-head">
                <div className="min-w-0">
                  <h2>{item.name}</h2>
                  <p className="muted m-0 inline-flex items-center gap-1.5">
                    <RiCalendarLine className="size-4 shrink-0" aria-hidden />
                    Nascimento: {item.birthDate}
                  </p>
                </div>
                <span className="queue-order" aria-label={`${index + 1}º da fila`}>
                  {String(index + 1).padStart(2, "0")}
                </span>
              </div>
              {item.signedAt && canWeigh ? (
                <WeighinForm
                  eventId={eventId}
                  registrationId={item.registrationId}
                  canReconcile={roles.includes("admin")}
                  outsideWindow={!weighinOpen}
                  paperRange={paperRange}
                />
              ) : !item.signedAt ? (
                <p className="muted m-0">
                  Ficha assinada pendente.{" "}
                  <Link className="text-link" href={`/eventos/${eventId}/atletas`}>
                    Conferir no credenciamento
                  </Link>
                </p>
              ) : (
                <p className="muted m-0">Aguarde a abertura do evento ou da janela de pesagem.</p>
              )}
            </section>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <RiCheckboxCircleLine aria-hidden />
          <strong>Nenhum atleta pendente de pesagem.</strong>
          <span>A fila está em dia. Novos inscritos confirmados aparecem aqui.</span>
        </div>
      )}

      <section className="panel mt-4">
        <div className="panel-head">
          <h2 className="panel-title">
            <RiScales3Line className="size-5 text-text-secondary" aria-hidden />
            Resultados registrados
          </h2>
          <span className="muted">Exibindo até 200 atletas</span>
        </div>
        <p className="panel-desc">Confira os números e decisões após cada registro.</p>
        {completed.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nº</th>
                  <th>Atleta</th>
                  <th>Decisão</th>
                </tr>
              </thead>
              <tbody>
                {completed.map((item) => {
                  const decision = decisionLabels[item.decision] ?? { label: item.decision, tone: "" as const };
                  return (
                    <tr key={item.id}>
                      <td className="cell-num">{item.bib ?? "—"}</td>
                      <td className="cell-strong">{item.name}</td>
                      <td>
                        <StatusPill tone={decision.tone}>{decision.label}</StatusPill>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted m-0">Nenhuma pesagem registrada ainda.</p>
        )}
      </section>
    </>
  );
}
