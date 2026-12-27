import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { RiArrowLeftLine, RiDownloadLine } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, guardianConsents, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { formatDate } from "@/lib/dates";
import { ButtonLink } from "@/components/base/buttons/button";
import { PrintButton } from "@/app/eventos/[eventId]/sumulas/[categoryId]/print-button";

export default async function RegistrationPrintPage({ params }: {
  params: Promise<{ eventId: string; registrationId: string }>;
}) {
  const { eventId, registrationId } = await params;
  const { event } = await requireEvent(eventId, ["admin", "credentialing", "weighin"]);
  const db = database();
  const [record] = await db.select({ registration: registrations, athlete: athletes })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(registrations.id, registrationId), eq(registrations.eventId, eventId),
      eq(athletes.organizerId, event.organizerId))).limit(1);
  if (!record) notFound();
  const entries = await db.select({ name: categories.name, division: categories.division })
    .from(categoryEntries).innerJoin(categories, eq(categories.id, categoryEntries.categoryId))
    .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.registrationId, registrationId)))
    .orderBy(categories.sortOrder, categories.name);
  const [guardian] = await db.select({ name: guardianConsents.guardianName }).from(guardianConsents)
    .where(and(eq(guardianConsents.eventId, eventId), eq(guardianConsents.athleteId, record.athlete.id))).limit(1);
  const signedAt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeStyle: "short",
    timeZone: event.timezone }).format(record.registration.createdAt);
  const cancellationUntil = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short",
    timeZone: event.timezone }).format(new Date(record.registration.createdAt.getTime() + 7 * 24 * 60 * 60 * 1000));
  const logo = event.brand.toLowerCase().includes("armaged") ? "/assets/armageddon.png" : "/assets/fccmf.png";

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
        <ButtonLink
          href={`/eventos/${eventId}/atletas/${registrationId}/ficha/pdf`}
          variant="secondary"
          leadingIcon={RiDownloadLine}
          className="h-11 rounded-xl px-3.5"
        >
          Baixar PDF da ficha
        </ButtonLink>
        <PrintButton />
      </div>
    </div>
    <article className="registration-paper">
      <header className="registration-paper-heading">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt={event.brand} />
        <div><p>FICHA INDIVIDUAL DE INSCRIÇÃO</p><h1>{event.name}</h1></div>
      </header>
      <div className="registration-paper-meta">
        <p><strong>Inscrição:</strong> {record.registration.id}</p>
        <p><strong>Confirmada em:</strong> {signedAt}</p>
        <p><strong>Situação atual:</strong> {record.registration.state === "withdrawn" ? "Retirada" : "Confirmada"}</p>
        <p><strong>Conferência da assinatura:</strong> {record.registration.signedAt ? "Registrada pela organização" : "Pendente"}</p>
      </div>
      <h2>Dados do atleta e do evento</h2>
      <div className="registration-paper-grid">
        <p><strong>Atleta</strong><br />{record.athlete.fullName}</p>
        <p><strong>Nascimento</strong><br />{formatDate(record.athlete.birthDate, event.timezone)}</p>
        <p><strong>Data do evento</strong><br />{formatDate(event.startsOn, event.timezone)}</p>
        <p><strong>Local</strong><br />{event.venue || "A definir"}</p>
        <p><strong>Treinador</strong><br />{record.registration.trainerName || "Não informado"}</p>
        <p><strong>Número do atleta</strong><br />{record.registration.bibNumber ?? "A definir na pesagem"}</p>
      </div>
      <h2>Categorias inscritas</h2>
      <ol>{entries.map((entry, index) => <li key={index}>{entry.division} — {entry.name}</li>)}</ol>
      <section className="registration-paper-policy">
        <h2>Cancelamento</h2>
        <p>A organização recebe pedidos de cancelamento em até 7 dias corridos da confirmação desta inscrição.
          Prazo desta ficha: até {cancellationUntil}. O pedido deve ser comunicado à organização e protocolado no sistema.
          Após esse prazo, o pedido também será registrado e analisado conforme as regras aplicáveis.</p>
        <p>Em contratações feitas fora do estabelecimento comercial, inclusive pela internet ou telefone,
          aplica-se o direito de arrependimento do art. 49 do Código de Defesa do Consumidor, observado
          seu marco legal de contagem e a restituição legal dos valores eventualmente pagos.
          Esta política não limita outros direitos do consumidor.</p>
      </section>
      <p className="registration-paper-declaration">Declaro que os dados acima correspondem à minha inscrição
        e que recebi as informações sobre o procedimento de cancelamento.</p>
      <div className="registration-signatures">
        <p><span>Assinatura do atleta</span></p>
        {guardian && <p><span>Assinatura do responsável: {guardian.name}</span></p>}
      </div>
      <p>Local e data da assinatura: __________________________________________________________</p>
      <footer>Via para conferência e assinatura. Guarde esta ficha assinada junto aos documentos do evento.</footer>
    </article>
  </>;
}
