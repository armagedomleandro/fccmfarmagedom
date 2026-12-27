import { and, eq, ilike, inArray } from "drizzle-orm";
import Link from "next/link";
import { Fragment } from "react";
import { database } from "@/db/client";
import { athletes, cancellationRequests, categories, registrations } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { withinWindow } from "@/lib/dates";
import { AddressFields } from "@/components/app/address-fields";
import { confirmSignedRegistration, createAthlete, processCancellation, registerAthlete, reinstateRegistration, requestCancellation, updateTrainer, withdrawRegistration } from "@/modules/athletes/actions";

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

  return <><p className="eyebrow">Atletas</p><h1>Inscritos e cadastro geral</h1>
    <form className="search-form"><input name="q" defaultValue={q} placeholder="Buscar atleta pelo nome" aria-label="Buscar atleta pelo nome" /><button>Buscar</button></form>
    <p><Link className="text-button" href={`/api/eventos/${eventId}/inscritos`}>Exportar inscrições em CSV ↗</Link></p>
    <section className="panel"><h2>Inscritos neste evento <small>({enrolled.length})</small></h2>
      <div className="table-wrap athlete-registration-list"><table className="data-table"><thead><tr><th>Nº</th><th>Atleta</th><th>Treinador</th><th>Ficha assinada</th><th>Inscrição</th><th>Pesagem</th></tr></thead>
        <tbody>{enrolled.map((item) => <Fragment key={item.id}><tr><td>{item.bib ?? "-"}</td><td>{item.fullName}</td><td>{item.trainerName ?? "-"}</td><td>{item.signedAt ? "Conferida" : "Pendente"}</td><td>{item.state}</td><td>{item.weighin}</td></tr>
          <tr className="registration-actions-row"><td colSpan={6}>
            <Link className="text-button" href={`/eventos/${eventId}/atletas/${item.id}/ficha`}>Imprimir ficha para assinatura</Link>
            {pendingByRegistration.has(item.id) && <p className="muted">Pedido de cancelamento protocolado; aguarda processamento.</p>}
            {canEdit && <details><summary>Gerenciar inscrição de {item.fullName}</summary>
              <p className="muted">Inscrição registrada em {dateTime(item.createdAt)}. A política do evento aceita pedidos em até 7 dias. Pedidos posteriores também podem ser protocolados para análise.</p>
              {item.state === "confirmed" && !item.signedAt && event.status !== "closed" && <form action={confirmSignedRegistration.bind(null, eventId, item.id)} className="registration-action-form">
                <label>Referência da ficha assinada<input name="reference" required minLength={3} maxLength={160} placeholder="Ex.: pasta do evento, ficha nº 12" /></label>
                <button>Confirmar ficha assinada</button></form>}
              {!pendingByRegistration.has(item.id) && <form action={requestCancellation.bind(null, eventId, item.id)} className="registration-action-form">
                <label>Canal do pedido<select name="channel" required defaultValue=""><option value="" disabled>Selecione</option><option value="presencial">Presencial</option><option value="telefone">Telefone</option><option value="email">E-mail</option><option value="online">Online</option><option value="outro">Outro</option></select></label>
                <label>Observação do atleta (opcional)<input name="reason" maxLength={500} placeholder="Não é necessário justificar a desistência" /></label>
                <button className="text-button">Protocolar pedido de cancelamento</button></form>}
              {event.status !== "closed" && <>
                {item.state === "confirmed" && <form action={updateTrainer.bind(null, eventId, item.id)} className="registration-action-form">
                  <label>Treinador<input name="trainerName" defaultValue={item.trainerName ?? ""} maxLength={160} placeholder="Nome que aparecerá na súmula" /></label>
                  <button>Salvar treinador</button></form>}
                {item.state === "confirmed" && item.weighin === "pending" && <form action={withdrawRegistration.bind(null, eventId, item.id)} className="registration-action-form">
                  <label>Motivo da desistência<input name="reason" required minLength={10} maxLength={500} /></label>
                  <button className="text-button">Registrar desistência</button></form>}
                {item.state === "withdrawn" && roles.includes("admin") && <form action={reinstateRegistration.bind(null, eventId, item.id)} className="registration-action-form">
                  <label>Motivo da reativação<input name="reason" required minLength={10} maxLength={500} /></label>
                  <button>Reativar inscrição</button></form>}
              </>}
            </details>}
          </td></tr></Fragment>)}</tbody></table>
        {!enrolled.length && <p className="muted">Nenhum inscrito encontrado.</p>}</div></section>
    {roles.includes("admin") && <section className="panel"><h2>Pedidos de cancelamento</h2>
      {pending.map((request) => <div className="registration-request" key={request.id}>
        <h3>{enrolled.find((item) => item.id === request.registrationId)?.fullName ?? "Atleta"}</h3>
        <p>Solicitado em {dateTime(request.requestedAt)} via {request.channel}. {request.withinSevenDays ? "Dentro de 7 dias da inscrição." : "Após 7 dias da inscrição; analisar os direitos aplicáveis."}</p>
        <p><Link className="text-button" href={`/eventos/${eventId}/atletas/${request.registrationId}/cancelamento/${request.id}`}>Abrir comprovante do pedido</Link></p>
        {request.reason && <p>Observação: {request.reason}</p>}
        <form action={processCancellation.bind(null, eventId, request.id)} className="registration-action-form">
          <label>Providência tomada<input name="resolution" required minLength={10} maxLength={500} placeholder="Ex.: inscrição retirada; restituição encaminhada à organização" /></label>
          <button>Efetivar cancelamento</button></form>
      </div>)}
      {!pending.length && <p className="muted">Nenhum pedido pendente entre os atletas exibidos.</p>}
      {requests.some((item) => item.status === "processed") && <details><summary>Pedidos processados</summary>
        {requests.filter((item) => item.status === "processed").map((item) =>
          <p key={item.id}><Link className="text-button" href={`/eventos/${eventId}/atletas/${item.registrationId}/cancelamento/${item.id}`}>
            {enrolled.find((a) => a.id === item.registrationId)?.fullName ?? "Atleta"} — {dateTime(item.requestedAt)}
          </Link></p>)}
      </details>}
    </section>}
    <section className="panel"><h2>Cadastro geral <small>({allAthletes.length}{allAthletes.length === 100 ? "+" : ""})</small></h2>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Nome</th><th>Nascimento</th></tr></thead><tbody>
        {allAthletes.map((item) => <tr key={item.id}><td>{item.fullName}</td><td>{item.birthDate ?? "-"}</td></tr>)}</tbody></table></div></section>
    {canEdit && <><section className="panel"><h2>Cadastrar atleta</h2><p className="muted">Antes de cadastrar, busque pelo nome para conferir possíveis duplicidades.</p>
      <form action={createAthlete.bind(null, eventId)} className="data-form"><label>Nome completo<input name="fullName" required minLength={3} /></label>
        <label>Nascimento<input type="date" name="birthDate" required /></label>
        <AddressFields /><button>Cadastrar</button></form></section>
      <section className="panel"><h2>Inscrever no evento</h2><p className="muted">Só atletas cadastrados aparecem na lista. A inscrição pode ter várias categorias e um treinador. Depois de confirmar, imprima a ficha individual para assinatura.</p>
        {!registrationOpen && <p className="muted" role="status">{event.status !== "open" ? "Evento em preparação ou encerrado: novas inscrições bloqueadas." : roles.includes("admin") ? "Fora do prazo: informe uma justificativa administrativa para cada inscrição." : "Inscrições fora do prazo para a equipe de credenciamento."}</p>}
        {canRegister &&
        <form action={registerAthlete.bind(null, eventId)} className="stack-form"><label>Atleta<select name="athleteId" required><option value="">Selecione</option>{allAthletes.map((a) => <option key={a.id} value={a.id}>{a.fullName} — {a.birthDate}</option>)}</select></label>
          <label>Nome do treinador<input name="trainerName" maxLength={160} placeholder="Será exibido na súmula" /></label>
          <fieldset><legend>Categorias</legend>{options.map((category) => <label className="check-row" key={category.id}><input type="checkbox" name="categoryId" value={category.id} />{category.division} — {category.name}</label>)}</fieldset>
          <details><summary>Autorização de responsável, se menor</summary><label>Nome do responsável<input name="guardianName" /></label>
            <label>Referência da autorização assinada<input name="consentReference" /></label><label className="check-row"><input type="checkbox" name="consentConfirmed" />Autorização conferida</label></details>
          {roles.includes("admin") && !registrationOpen && <label>Motivo da exceção fora do prazo<input name="exceptionReason" minLength={10} maxLength={500} required /></label>}
          <button className="primary-button" disabled={!options.length}>Confirmar inscrição</button></form>}</section></>}
  </>;
}
