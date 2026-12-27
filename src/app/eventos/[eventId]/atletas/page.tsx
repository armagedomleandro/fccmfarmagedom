import { and, eq, ilike, inArray } from "drizzle-orm";
import Link from "next/link";
import { Fragment } from "react";
import {
  RiDownloadLine,
  RiErrorWarningLine,
  RiFileWarningLine,
  RiGroupLine,
  RiPrinterLine,
  RiSearchLine,
  RiUserAddLine,
} from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, cancellationRequests, categories, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { withinWindow } from "@/lib/dates";
import { AddressFields } from "@/components/app/address-fields";
import { confirmSignedRegistration, createAthlete, processCancellation, registerAthlete, reinstateRegistration, requestCancellation, updateTrainer, withdrawRegistration } from "@/modules/athletes/actions";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { PageHeader } from "@/components/ui/page-header";
import { CheckField, Field, SelectField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Disclosure } from "@/components/ui/disclosure";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";

const stateLabels: Record<string, { label: string; tone: StatusTone }> = {
  confirmed: { label: "Confirmada", tone: "is-ok" },
  awaiting_weighin: { label: "Aguardando pesagem", tone: "is-info" },
  withdrawn: { label: "Retirada", tone: "is-danger" },
  draft: { label: "Rascunho", tone: "" },
};

const weighinLabels: Record<string, { label: string; tone: StatusTone }> = {
  pending: { label: "Aguardando", tone: "is-warn" },
  fit: { label: "Apto", tone: "is-ok" },
  rejected: { label: "Reprovado", tone: "is-danger" },
  withdrawn: { label: "Desistente", tone: "is-info" },
};

const channelOptions = [
  { value: "presencial", label: "Presencial" },
  { value: "telefone", label: "Telefone" },
  { value: "email", label: "E-mail" },
  { value: "online", label: "Online" },
  { value: "outro", label: "Outro" },
];

function Pill({ label, tone = "" }: { label: string; tone?: StatusTone }) {
  return <StatusPill tone={tone}>{label}</StatusPill>;
}

export default async function AthletesPage({ params, searchParams }: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const { eventId } = await params;
  const { q = "" } = await searchParams;
  const { event, roles } = await requireEvent(eventId, ["admin", "credentialing", "weighin"]);
  const db = database();
  const allAthletes = await db.select({ id: athletes.id, fullName: athletes.fullName, birthDate: athletes.birthDate })
    .from(athletes).where(and(eq(athletes.organizerId, event.organizerId), q ? ilike(athletes.fullName, `%${q.slice(0, 80)}%`) : undefined))
    .orderBy(athletes.fullName).limit(100);
  const enrolled = await db.select({ id: registrations.id, fullName: athletes.fullName,
    trainerName: registrations.trainerName, state: registrations.state, weighin: registrations.weighinState,
    bib: registrations.bibNumber, createdAt: registrations.createdAt, signedAt: registrations.signedAt })
    .from(registrations).innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(registrations.eventId, eventId), q ? ilike(athletes.fullName, `%${q.slice(0, 80)}%`) : undefined))
    .orderBy(athletes.fullName).limit(200);
  const requests = enrolled.length ? await db.select().from(cancellationRequests)
    .where(and(eq(cancellationRequests.eventId, eventId),
      inArray(cancellationRequests.registrationId, enrolled.map((item) => item.id))))
    .orderBy(cancellationRequests.requestedAt) : [];
  const pending = requests.filter((item) => item.status === "pending");
  const pendingByRegistration = new Map(pending.map((item) => [item.registrationId, item]));
  const options = await db.select().from(categories).where(and(eq(categories.eventId, eventId), eq(categories.state, "open")))
    .orderBy(categories.sortOrder, categories.name);
  const canEdit = roles.includes("admin") || roles.includes("credentialing");
  const registrationOpen = event.status === "open" && withinWindow(new Date(), event.registrationOpensAt, event.registrationClosesAt);
  const canRegister = event.status === "open" && (registrationOpen || roles.includes("admin"));
  const dateTime = (date: Date) => new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short", timeStyle: "short", timeZone: event.timezone,
  }).format(date);
  const athleteOptions = allAthletes.map((athlete) => ({
    value: athlete.id,
    label: `${athlete.fullName} — ${athlete.birthDate ?? "nascimento não informado"}`,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Atletas"
        title="Inscritos e cadastro geral"
        subtitle="Busque pelo nome, acompanhe o credenciamento e gerencie as inscrições deste evento."
      />

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <form className="search-bar" role="search">
          <Field
            name="q"
            type="search"
            defaultValue={q}
            placeholder="Buscar atleta pelo nome"
            aria-label="Buscar atleta pelo nome"
            leadingIcon={RiSearchLine}
          />
          <Button type="submit" variant="secondary" leadingIcon={RiSearchLine} className="h-11 shrink-0 rounded-xl px-3.5">
            Buscar
          </Button>
        </form>
        <ButtonLink
          href={`/api/eventos/${eventId}/inscritos`}
          variant="ghost"
          size="medium"
          leadingIcon={RiDownloadLine}
          className="h-11 rounded-xl px-3"
        >
          Exportar inscrições em CSV
        </ButtonLink>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">
            <RiGroupLine className="size-5 text-text-secondary" aria-hidden />
            Inscritos neste evento <small>({enrolled.length})</small>
          </h2>
        </div>
        {enrolled.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nº</th>
                  <th>Atleta</th>
                  <th>Treinador</th>
                  <th>Ficha assinada</th>
                  <th>Inscrição</th>
                  <th>Pesagem</th>
                </tr>
              </thead>
              <tbody>
                {enrolled.map((item) => {
                  const state = stateLabels[item.state] ?? { label: item.state, tone: "" };
                  const weighin = weighinLabels[item.weighin] ?? { label: item.weighin, tone: "" };
                  const pendingRequest = pendingByRegistration.has(item.id);
                  return (
                    <Fragment key={item.id}>
                      <tr>
                        <td className="cell-num">{item.bib ?? "—"}</td>
                        <td className="cell-strong">{item.fullName}</td>
                        <td className="cell-muted">{item.trainerName ?? "—"}</td>
                        <td>{item.signedAt ? <Pill label="Conferida" tone="is-ok" /> : <Pill label="Pendente" tone="is-warn" />}</td>
                        <td><Pill label={state.label} tone={state.tone} /></td>
                        <td><Pill label={weighin.label} tone={weighin.tone} /></td>
                      </tr>
                      <tr className="sub-row">
                        <td colSpan={6}>
                          <div className="row-actions">
                            <Link className="text-link" href={`/eventos/${eventId}/atletas/${item.id}/ficha`}>
                              <RiPrinterLine className="size-4" aria-hidden />
                              Imprimir ficha para assinatura
                            </Link>
                            {pendingRequest && (
                              <p className="registration-pending">
                                <RiFileWarningLine className="size-4" aria-hidden />
                                Pedido de cancelamento protocolado; aguarda processamento.
                              </p>
                            )}
                            {canEdit && (
                              <Disclosure summary={`Gerenciar inscrição de ${item.fullName}`}>
                                <p className="muted m-0">
                                  Inscrição registrada em {dateTime(item.createdAt)}. A política do evento aceita pedidos em até 7 dias.
                                  Pedidos posteriores também podem ser protocolados para análise.
                                </p>
                                <div className="action-grid">
                                  {item.state === "confirmed" && !item.signedAt && event.status !== "closed" && (
                                    <div className="action-card">
                                      <p className="action-card-title">Conferir ficha assinada</p>
                                      <form action={confirmSignedRegistration.bind(null, eventId, item.id)}>
                                        <Field
                                          label="Referência da ficha assinada"
                                          name="reference"
                                          required
                                          minLength={3}
                                          maxLength={160}
                                          placeholder="Ex.: pasta do evento, ficha nº 12"
                                        />
                                        <SubmitButton variant="secondary" className="h-11 justify-self-start">
                                          Confirmar ficha assinada
                                        </SubmitButton>
                                      </form>
                                    </div>
                                  )}
                                  {!pendingRequest && (
                                    <div className="action-card">
                                      <p className="action-card-title">Protocolar pedido de cancelamento</p>
                                      <form action={requestCancellation.bind(null, eventId, item.id)}>
                                        <SelectField label="Canal do pedido" name="channel" options={channelOptions} required />
                                        <Field
                                          label="Observação do atleta (opcional)"
                                          name="reason"
                                          maxLength={500}
                                          placeholder="Não é necessário justificar a desistência"
                                        />
                                        <SubmitButton variant="secondary" className="h-11 justify-self-start">
                                          Protocolar pedido de cancelamento
                                        </SubmitButton>
                                      </form>
                                    </div>
                                  )}
                                  {event.status !== "closed" && item.state === "confirmed" && (
                                    <div className="action-card">
                                      <p className="action-card-title">Treinador na súmula</p>
                                      <form action={updateTrainer.bind(null, eventId, item.id)}>
                                        <Field
                                          label="Treinador"
                                          name="trainerName"
                                          defaultValue={item.trainerName ?? ""}
                                          maxLength={160}
                                          placeholder="Nome que aparecerá na súmula"
                                        />
                                        <SubmitButton variant="secondary" className="h-11 justify-self-start">
                                          Salvar treinador
                                        </SubmitButton>
                                      </form>
                                    </div>
                                  )}
                                  {event.status !== "closed" && item.state === "confirmed" && item.weighin === "pending" && (
                                    <div className="action-card">
                                      <p className="action-card-title">Registrar desistência</p>
                                      <form action={withdrawRegistration.bind(null, eventId, item.id)}>
                                        <Field label="Motivo da desistência" name="reason" required minLength={10} maxLength={500} />
                                        <ConfirmSubmitButton
                                          variant="danger"
                                          className="h-11 justify-self-start"
                                          pendingLabel="Registrando..."
                                          message={`Registrar a desistência de ${item.fullName}? A inscrição será marcada como retirada.`}
                                        >
                                          Registrar desistência
                                        </ConfirmSubmitButton>
                                      </form>
                                    </div>
                                  )}
                                  {event.status !== "closed" && item.state === "withdrawn" && roles.includes("admin") && (
                                    <div className="action-card">
                                      <p className="action-card-title">Reativar inscrição</p>
                                      <form action={reinstateRegistration.bind(null, eventId, item.id)}>
                                        <Field label="Motivo da reativação" name="reason" required minLength={10} maxLength={500} />
                                        <SubmitButton variant="secondary" className="h-11 justify-self-start">
                                          Reativar inscrição
                                        </SubmitButton>
                                      </form>
                                    </div>
                                  )}
                                </div>
                              </Disclosure>
                            )}
                          </div>
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <RiGroupLine aria-hidden />
            <strong>Nenhum inscrito encontrado.</strong>
            <span>{q ? "Tente outro nome ou limpe a busca." : "Cadastre um atleta e faça a primeira inscrição no evento."}</span>
          </div>
        )}
      </section>

      {roles.includes("admin") && (
        <section className="panel mt-4">
          <div className="panel-head">
            <h2 className="panel-title">
              <RiFileWarningLine className="size-5 text-text-secondary" aria-hidden />
              Pedidos de cancelamento
            </h2>
            {pending.length > 0 && <Pill label={`${pending.length} pendente(s)`} tone="is-warn" />}
          </div>
          {pending.length ? (
            <div className="request-list">
              {pending.map((request) => (
                <article className="request-card" key={request.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3>{enrolled.find((item) => item.id === request.registrationId)?.fullName ?? "Atleta"}</h3>
                    <Pill label="Aguardando análise" tone="is-warn" />
                  </div>
                  <p>
                    Solicitado em {dateTime(request.requestedAt)} via {request.channel}.{" "}
                    {request.withinSevenDays ? "Dentro de 7 dias da inscrição." : "Após 7 dias da inscrição; analisar os direitos aplicáveis."}
                  </p>
                  {request.reason && <p>Observação: {request.reason}</p>}
                  <div>
                    <Link className="text-link" href={`/eventos/${eventId}/atletas/${request.registrationId}/cancelamento/${request.id}`}>
                      Abrir comprovante do pedido
                    </Link>
                  </div>
                  <form action={processCancellation.bind(null, eventId, request.id)} className="grid gap-2.5">
                    <Field
                      label="Providência tomada"
                      name="resolution"
                      required
                      minLength={10}
                      maxLength={500}
                      placeholder="Ex.: inscrição retirada; restituição encaminhada à organização"
                    />
                    <ConfirmSubmitButton
                      variant="danger"
                      className="h-11 justify-self-start"
                      pendingLabel="Efetivando..."
                      message="Efetivar o cancelamento desta inscrição? Esta ação será registrada no comprovante do pedido."
                    >
                      Efetivar cancelamento
                    </ConfirmSubmitButton>
                  </form>
                </article>
              ))}
            </div>
          ) : (
            <p className="muted m-0">Nenhum pedido pendente entre os atletas exibidos.</p>
          )}
          {requests.some((item) => item.status === "processed") && (
            <Disclosure summary="Pedidos processados" className="mt-3.5">
              <div className="grid gap-1.5">
                {requests.filter((item) => item.status === "processed").map((item) => (
                  <Link key={item.id} className="text-link" href={`/eventos/${eventId}/atletas/${item.registrationId}/cancelamento/${item.id}`}>
                    {enrolled.find((athlete) => athlete.id === item.registrationId)?.fullName ?? "Atleta"} — {dateTime(item.requestedAt)}
                  </Link>
                ))}
              </div>
            </Disclosure>
          )}
        </section>
      )}

      <section className="panel mt-4">
        <div className="panel-head">
          <h2 className="panel-title">
            Cadastro geral <small>({allAthletes.length}{allAthletes.length === 100 ? "+" : ""})</small>
          </h2>
        </div>
        {allAthletes.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Nascimento</th>
                </tr>
              </thead>
              <tbody>
                {allAthletes.map((item) => (
                  <tr key={item.id}>
                    <td className="cell-strong">{item.fullName}</td>
                    <td className="cell-muted">{item.birthDate ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted m-0">Nenhum atleta cadastrado encontrado.</p>
        )}
      </section>

      {canEdit && (
        <div className="mt-4 grid gap-4 xl:grid-cols-2 xl:items-start">
          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">
                <RiUserAddLine className="size-5 text-text-secondary" aria-hidden />
                Cadastrar atleta
              </h2>
            </div>
            <p className="panel-desc">Antes de cadastrar, busque pelo nome para conferir possíveis duplicidades.</p>
            <form action={createAthlete.bind(null, eventId)} className="form-grid cols-2">
              <Field label="Nome completo" name="fullName" required minLength={3} autoComplete="off" />
              <Field label="Nascimento" name="birthDate" type="date" required />
              <AddressFields />
              <div className="form-actions">
                <SubmitButton variant="secondary" leadingIcon={RiUserAddLine} pendingLabel="Cadastrando...">
                  Cadastrar atleta
                </SubmitButton>
              </div>
            </form>
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2 className="panel-title">
                <RiGroupLine className="size-5 text-text-secondary" aria-hidden />
                Inscrever no evento
              </h2>
            </div>
            <p className="panel-desc">
              Só atletas cadastrados aparecem na lista. A inscrição pode ter várias categorias e um treinador.
              Depois de confirmar, imprima a ficha individual para assinatura.
            </p>
            {!registrationOpen && (
              <p className="form-notice is-warn" role="status">
                <RiErrorWarningLine aria-hidden />
                <span>
                  {event.status !== "open"
                    ? "Evento em preparação ou encerrado: novas inscrições bloqueadas."
                    : roles.includes("admin")
                      ? "Fora do prazo: informe uma justificativa administrativa para cada inscrição."
                      : "Inscrições fora do prazo para a equipe de credenciamento."}
                </span>
              </p>
            )}
            {canRegister && (
              <form action={registerAthlete.bind(null, eventId)} className="form-grid cols-2">
                <div className="full-span">
                  <SelectField label="Atleta" name="athleteId" options={athleteOptions} required placeholder="Selecione o atleta" />
                </div>
                <Field label="Nome do treinador" name="trainerName" maxLength={160} placeholder="Será exibido na súmula" />
                {roles.includes("admin") && !registrationOpen && (
                  <Field
                    label="Motivo da exceção fora do prazo"
                    name="exceptionReason"
                    minLength={10}
                    maxLength={500}
                    required
                  />
                )}
                <fieldset className="fieldset-reset full-span">
                  <legend>Categorias</legend>
                  {options.length ? (
                    <div className="checkbox-grid">
                      {options.map((category) => (
                        <CheckField key={category.id} name="categoryId" value={category.id}>
                          {category.division} — {category.name}
                        </CheckField>
                      ))}
                    </div>
                  ) : (
                    <p className="muted m-0">Nenhuma categoria aberta. Cadastre as categorias em Configurações.</p>
                  )}
                </fieldset>
                <Disclosure summary="Autorização de responsável, se menor" className="full-span">
                  <div className="form-grid cols-2">
                    <Field label="Nome do responsável" name="guardianName" />
                    <Field label="Referência da autorização assinada" name="consentReference" />
                    <div className="full-span">
                      <CheckField name="consentConfirmed" value="on">
                        Autorização conferida
                      </CheckField>
                    </div>
                  </div>
                </Disclosure>
                <div className="form-actions">
                  <SubmitButton leadingIcon={RiGroupLine} disabled={!options.length} pendingLabel="Inscrevendo...">
                    Confirmar inscrição
                  </SubmitButton>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
