import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { RiArrowLeftLine } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, cancellationRequests, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { ButtonLink } from "@/components/base/buttons/button";
import { PrintButton } from "@/app/eventos/[eventId]/sumulas/[categoryId]/print-button";

export default async function CancellationReceipt({ params }: {
  params: Promise<{ eventId: string; registrationId: string; requestId: string }>;
}) {
  const { eventId, registrationId, requestId } = await params;
  const { event } = await requireEvent(eventId, ["admin", "credentialing", "weighin"]);
  const [record] = await database().select({ request: cancellationRequests, athleteName: athletes.fullName })
    .from(cancellationRequests)
    .innerJoin(registrations, eq(registrations.id, cancellationRequests.registrationId))
    .innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(cancellationRequests.id, requestId), eq(cancellationRequests.eventId, eventId),
      eq(cancellationRequests.registrationId, registrationId), eq(registrations.eventId, eventId),
      eq(athletes.organizerId, event.organizerId))).limit(1);
  if (!record) notFound();
  const dateTime = (date: Date) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "long",
    timeStyle: "short", timeZone: event.timezone }).format(date);
  return <>
    <div className="registration-print-actions sheet-actions">
      <ButtonLink
        href={`/eventos/${eventId}/atletas`}
        variant="ghost"
        leadingIcon={RiArrowLeftLine}
        className="h-11 rounded-xl px-3"
      >
        Voltar aos atletas
      </ButtonLink>
      <div className="sheet-actions-group">
        <PrintButton />
      </div>
    </div>
    <article className="registration-paper registration-receipt">
      <header className="registration-paper-heading">
        <div><p>COMPROVANTE DE SOLICITAÇÃO</p><h1>Pedido de cancelamento</h1></div>
      </header>
      <h2>{event.name}</h2>
      <div className="registration-paper-meta">
        <p><strong>Protocolo:</strong> {record.request.id}</p>
        <p><strong>Inscrição:</strong> {registrationId}</p>
        <p><strong>Atleta:</strong> {record.athleteName}</p>
        <p><strong>Recebido em:</strong> {dateTime(record.request.requestedAt)}</p>
        <p><strong>Canal:</strong> {record.request.channel}</p>
        <p><strong>Situação:</strong> {record.request.status === "pending" ? "Recebido, aguardando processamento" : "Processado"}</p>
      </div>
      {record.request.reason && <p><strong>Observação informada:</strong> {record.request.reason}</p>}
      <p>Este comprovante confirma o recebimento da solicitação na data indicada. Não é necessário
        justificar o exercício do direito de arrependimento quando ele for aplicável. A organização
        analisará as providências de cancelamento e de eventual restituição conforme a legislação
        e a política informada na ficha de inscrição.</p>
      {record.request.status === "processed" && <p><strong>Providência registrada:</strong> {record.request.resolution}</p>}
      <p>Guarde este número de protocolo para acompanhar o pedido com a organização.</p>
      <footer>Documento gerado pelo sistema FCCMF / Armageddon.</footer>
    </article>
  </>;
}
