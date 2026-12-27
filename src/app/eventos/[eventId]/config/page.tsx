import { and, eq } from "drizzle-orm";
import { database } from "@/db/client";
import { categories, eventRoles, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { archiveCategory, createCategory, restoreCategory, updateCategory, updateEvent } from "@/modules/events/actions";
import { createTeamUser, grantEventRole, resetTeamPassword, revokeEventRole, setTeamUserActive } from "@/modules/users/actions";

function localValue(date: Date | null) {
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return parts.replace(" ", "T");
}

export default async function ConfigPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, user, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) return <p>Acesso restrito à administração.</p>;
  const db = database();
  const list = await db.select().from(categories).where(eq(categories.eventId, eventId)).orderBy(categories.division, categories.sortOrder);
  const team = await db.select({ userId: users.id, name: users.displayName, username: users.username,
    role: eventRoles.role, active: eventRoles.active, accountActive: users.active,
    isDeveloper: users.isDeveloper }).from(eventRoles)
    .innerJoin(users, eq(users.id, eventRoles.userId)).where(eq(eventRoles.eventId, eventId)).orderBy(users.displayName);
  const organizationUsers = await db.select({ id: users.id, name: users.displayName, username: users.username })
    .from(users).where(and(eq(users.organizerId, event.organizerId), eq(users.active, true)))
    .orderBy(users.displayName);
  return <><p className="eyebrow">Configurações</p><h1>Evento e categorias</h1><p className="muted">Os horários são informados no fuso de Fortaleza. Sem prazo cadastrado, a inscrição e a pesagem ficam fechadas.</p>
    <section className="panel"><h2>Dados do evento</h2><form action={updateEvent.bind(null, eventId)} className="data-form event-settings-form">
      <label>Nome<input name="name" required defaultValue={event.name} /></label>
      <label>Data do evento<input name="startsOn" type="date" defaultValue={event.startsOn ?? ""} /></label>
      <label>Local<input name="venue" defaultValue={event.venue ?? ""} /></label>
      <label>Situação<select name="status" defaultValue={event.status}><option value="draft">Em preparação</option><option value="open">Aberto</option><option value="closed">Encerrado</option></select></label>
      <label>Inscrições: início<input name="registrationOpensAt" type="datetime-local" defaultValue={localValue(event.registrationOpensAt)} /></label>
      <label>Inscrições: fim<input name="registrationClosesAt" type="datetime-local" defaultValue={localValue(event.registrationClosesAt)} /></label>
      <label>Pesagem: início<input name="weighinOpensAt" type="datetime-local" defaultValue={localValue(event.weighinOpensAt)} /></label>
      <label>Pesagem: fim<input name="weighinClosesAt" type="datetime-local" defaultValue={localValue(event.weighinClosesAt)} /></label>
      <label>Contingência: número inicial<input name="reservedBibStart" type="number" min={1} max={99999} defaultValue={event.reservedBibStart ?? ""} /></label>
      <label>Contingência: número final<input name="reservedBibEnd" type="number" min={1} max={99999} defaultValue={event.reservedBibEnd ?? ""} /></label>
      <button>Salvar alterações</button></form></section>
    <section className="panel"><h2>Categorias</h2>{list.length ? <div className="category-list">
      {list.map((c) => <article className="category-item" key={c.id}>
        <div className="category-item-heading"><div><strong>{c.division} · {c.name}</strong><span>Ordem {c.sortOrder} · {c.state === "archived" ? "Arquivada" : c.state === "closed" ? "Súmula fechada" : "Aberta"}</span></div>
          {event.status !== "closed" && c.state === "archived" && <form action={restoreCategory.bind(null, eventId, c.id)}><button className="text-button">Reativar</button></form>}
          {event.status !== "closed" && c.state === "open" && <form action={archiveCategory.bind(null, eventId, c.id)}><button className="text-button">Arquivar</button></form>}</div>
        {event.status !== "closed" && c.state === "open" && <details className="category-edit"><summary>Editar categoria</summary>
          <form action={updateCategory.bind(null, eventId, c.id)} className="data-form">
            <label>Divisão<input name="division" defaultValue={c.division} required minLength={2} maxLength={80} /></label>
            <label>Nome<input name="name" defaultValue={c.name} required minLength={2} maxLength={120} /></label>
            <label>Ordem<input name="sortOrder" type="number" defaultValue={c.sortOrder} min={0} max={9999} required /></label>
            <button>Salvar categoria</button></form></details>}
      </article>)}</div> : <p className="muted">Nenhuma categoria cadastrada. Confirme a lista oficial antes de adicioná-las.</p>}
      {event.status !== "closed" && <><h3>Adicionar categoria</h3><form action={createCategory.bind(null, eventId)} className="data-form"><label>Divisão<input name="division" required placeholder="Ex.: Classic Physique" /></label>
        <label>Nome<input name="name" required placeholder="Ex.: Estreantes" /></label><button>Adicionar</button></form></>}</section>
    <section className="panel"><h2>Equipe e permissões</h2><p className="muted">Cada pessoa usa sua própria conta. Compartilhe a senha inicial por um canal seguro.</p>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th><th></th></tr></thead><tbody>
        {team.map((member) => <tr key={`${member.userId}-${member.role}`}><td>{member.name}</td><td>{member.username}</td><td>{member.role}</td><td>{!member.accountActive ? "Conta desativada" : member.active ? "Ativo" : "Revogado"}</td>
          <td>{member.active && <form action={revokeEventRole.bind(null, eventId, member.userId, member.role)}><button className="text-button">Revogar</button></form>}</td></tr>)}</tbody></table></div>
      <details className="category-edit"><summary>Ativar ou desativar contas</summary>
        <p className="muted">Desativar encerra as sessões da pessoa e bloqueia o acesso em todos os eventos. O histórico permanece registrado.</p>
        <div className="team-account-actions">{Array.from(new Map(team.filter((member) => !member.isDeveloper && member.userId !== user.id)
          .map((member) => [member.userId, member])).values()).map((member) =>
          <form key={member.userId} action={setTeamUserActive.bind(null, eventId, member.userId, !member.accountActive)}>
            <span>{member.name} — {member.username}</span>
            <button className="text-button" type="submit">{member.accountActive ? "Desativar conta" : "Reativar conta"}</button>
          </form>)}</div>
      </details>
      <details className="category-edit"><summary>Redefinir senha de alguém da equipe</summary>
        <p className="muted">A senha temporária encerra as sessões anteriores. No próximo acesso, a pessoa terá de escolher outra senha.</p>
        {Array.from(new Map(team.filter((member) => member.active && !member.isDeveloper && member.userId !== user.id)
          .map((member) => [member.userId, member])).values()).map((member) =>
          <form key={member.userId} action={resetTeamPassword.bind(null, eventId, member.userId)} className="data-form">
            <p>{member.name} — {member.username}</p>
            <label>Nova senha temporária<input name="password" type="password" minLength={6} maxLength={256} required autoComplete="new-password" /></label>
            <label>Motivo da redefinição<input name="reason" minLength={10} maxLength={500} required /></label>
            <button>Redefinir acesso</button>
          </form>)}
      </details>
      <h3>Dar acesso a alguém já cadastrado</h3><form action={grantEventRole.bind(null, eventId)} className="data-form">
        <label>Usuário<select name="userId" required><option value="">Selecione</option>{organizationUsers.map((person) =>
          <option key={person.id} value={person.id}>{person.name} — {person.username}</option>)}</select></label>
        <label>Papel<select name="role"><option value="credentialing">Credenciamento</option><option value="weighin">Pesagem</option><option value="judge">Juiz</option><option value="photographer">Fotógrafo</option><option value="coordination">Coordenação</option><option value="admin">Administrador</option></select></label>
        <button>Dar acesso ao evento</button></form>
      <h3>Cadastrar novo usuário</h3><form action={createTeamUser.bind(null, eventId)} className="data-form">
        <label>Nome<input name="displayName" required minLength={3} /></label>
        <label>E-mail<input name="username" type="email" required /></label>
        <label>Senha inicial (mínimo 6 caracteres)<input name="password" type="password" minLength={6} required autoComplete="new-password" /></label>
        <label>Papel<select name="role"><option value="credentialing">Credenciamento</option><option value="weighin">Pesagem</option><option value="judge">Juiz</option><option value="photographer">Fotógrafo</option><option value="coordination">Coordenação</option><option value="admin">Administrador</option></select></label>
        <button>Adicionar à equipe</button></form></section></>;
}
