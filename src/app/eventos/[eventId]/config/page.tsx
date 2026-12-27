import { and, eq } from "drizzle-orm";
import { RiAddLine, RiArchiveLine, RiKey2Line, RiLockLine, RiRefreshLine, RiSaveLine, RiShieldUserLine, RiTeamLine, RiUserAddLine } from "@remixicon/react";
import { database } from "@/db/client";
import { categories, eventRoles, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { archiveCategory, createCategory, restoreCategory, updateCategory, updateEvent } from "@/modules/events/actions";
import { createTeamUser, grantEventRole, resetTeamPassword, revokeEventRole, setTeamUserActive } from "@/modules/users/actions";
import { PageHeader } from "@/components/ui/page-header";
import { Field, SelectField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { Disclosure } from "@/components/ui/disclosure";
import { StatusPill, type StatusTone } from "@/components/ui/status-pill";

function localValue(date: Date | null) {
  if (!date) return "";
  const parts = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit",
    day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  return parts.replace(" ", "T");
}

const statusOptions = [
  { value: "draft", label: "Em preparação" },
  { value: "open", label: "Aberto" },
  { value: "closed", label: "Encerrado" },
];

const roleOptions = [
  { value: "credentialing", label: "Credenciamento" },
  { value: "weighin", label: "Pesagem" },
  { value: "judge", label: "Juiz" },
  { value: "photographer", label: "Fotógrafo" },
  { value: "coordination", label: "Coordenação" },
  { value: "admin", label: "Administrador" },
];

const roleLabels: Record<string, string> = Object.fromEntries(roleOptions.map((role) => [role.value, role.label]));

const categoryStatus: Record<string, { label: string; tone: StatusTone }> = {
  archived: { label: "Arquivada", tone: "" },
  closed: { label: "Súmula fechada", tone: "is-info" },
  review: { label: "Em revisão", tone: "is-warn" },
  open: { label: "Aberta", tone: "is-ok" },
};

export default async function ConfigPage({ params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const { event, user, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) {
    return (
      <>
        <PageHeader eyebrow="Configurações" title="Acesso restrito" subtitle="Somente a administração do evento pode alterar estas configurações." />
        <div className="empty-state">
          <RiLockLine aria-hidden />
          <strong>Acesso restrito à administração.</strong>
        </div>
      </>
    );
  }
  const db = database();
  const list = await db.select().from(categories).where(eq(categories.eventId, eventId)).orderBy(categories.division, categories.sortOrder);
  const team = await db.select({ userId: users.id, name: users.displayName, username: users.username,
    role: eventRoles.role, active: eventRoles.active, accountActive: users.active,
    isDeveloper: users.isDeveloper }).from(eventRoles)
    .innerJoin(users, eq(users.id, eventRoles.userId)).where(eq(eventRoles.eventId, eventId)).orderBy(users.displayName);
  const organizationUsers = await db.select({ id: users.id, name: users.displayName, username: users.username })
    .from(users).where(and(eq(users.organizerId, event.organizerId), eq(users.active, true)))
    .orderBy(users.displayName);
  const userOptions = organizationUsers.map((person) => ({ value: person.id, label: `${person.name} — ${person.username}` }));
  const accountMembers = Array.from(new Map(team.filter((member) => !member.isDeveloper && member.userId !== user.id)
    .map((member) => [member.userId, member])).values());
  const resetMembers = Array.from(new Map(team.filter((member) => member.active && !member.isDeveloper && member.userId !== user.id)
    .map((member) => [member.userId, member])).values());

  return (
    <>
      <PageHeader
        eyebrow="Configurações"
        title="Evento e categorias"
        subtitle="Os horários são informados no fuso de Fortaleza. Sem prazo cadastrado, a inscrição e a pesagem ficam fechadas."
      />

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Dados do evento</h2>
          <StatusPill tone={event.status === "open" ? "is-ok" : event.status === "closed" ? "is-info" : "is-warn"}>
            {statusOptions.find((option) => option.value === event.status)?.label ?? event.status}
          </StatusPill>
        </div>
        <form action={updateEvent.bind(null, eventId)} className="form-grid cols-3">
          <Field label="Nome" name="name" required defaultValue={event.name} />
          <Field label="Data do evento" name="startsOn" type="date" defaultValue={event.startsOn ?? ""} />
          <Field label="Local" name="venue" defaultValue={event.venue ?? ""} />
          <SelectField label="Situação" name="status" options={statusOptions} defaultValue={event.status} />
          <Field label="Inscrições: início" name="registrationOpensAt" type="datetime-local" defaultValue={localValue(event.registrationOpensAt)} />
          <Field label="Inscrições: fim" name="registrationClosesAt" type="datetime-local" defaultValue={localValue(event.registrationClosesAt)} />
          <Field label="Pesagem: início" name="weighinOpensAt" type="datetime-local" defaultValue={localValue(event.weighinOpensAt)} />
          <Field label="Pesagem: fim" name="weighinClosesAt" type="datetime-local" defaultValue={localValue(event.weighinClosesAt)} />
          <Field label="Contingência: número inicial" name="reservedBibStart" type="number" min={1} max={99999} defaultValue={event.reservedBibStart != null ? String(event.reservedBibStart) : ""} inputMode="numeric" />
          <Field label="Contingência: número final" name="reservedBibEnd" type="number" min={1} max={99999} defaultValue={event.reservedBibEnd != null ? String(event.reservedBibEnd) : ""} inputMode="numeric" />
          <div className="form-actions">
            <SubmitButton leadingIcon={RiSaveLine} pendingLabel="Salvando...">
              Salvar alterações
            </SubmitButton>
          </div>
        </form>
      </section>

      <section className="panel mt-4">
        <div className="panel-head">
          <h2 className="panel-title">
            <RiArchiveLine className="size-5 text-text-secondary" aria-hidden />
            Categorias
          </h2>
          {list.length > 0 && <StatusPill>{list.length} cadastrada(s)</StatusPill>}
        </div>
        {list.length ? (
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((category) => {
              const status = categoryStatus[category.state] ?? { label: category.state, tone: "" as StatusTone };
              return (
                <article className="category-card" key={category.id}>
                  <div className="category-card-head">
                    <div className="category-card-copy">
                      <strong>{category.division} · {category.name}</strong>
                      <span>Ordem {category.sortOrder}</span>
                    </div>
                    <StatusPill tone={status.tone}>{status.label}</StatusPill>
                  </div>
                  {event.status !== "closed" && (category.state === "archived" || category.state === "open") && (
                    <div className="flex flex-wrap items-center gap-2">
                      {category.state === "archived" && (
                        <form action={restoreCategory.bind(null, eventId, category.id)}>
                          <SubmitButton variant="secondary" size="small" leadingIcon={RiRefreshLine} className="h-9 rounded-lg px-2.5" pendingLabel="Reativando...">
                            Reativar
                          </SubmitButton>
                        </form>
                      )}
                      {category.state === "open" && (
                        <form action={archiveCategory.bind(null, eventId, category.id)}>
                          <ConfirmSubmitButton
                            variant="secondary"
                            size="small"
                            leadingIcon={RiArchiveLine}
                            className="h-9 rounded-lg px-2.5"
                            pendingLabel="Arquivando..."
                            message={`Arquivar a categoria ${category.division} · ${category.name}? Ela deixa de aparecer nas súmulas e no julgamento.`}
                          >
                            Arquivar
                          </ConfirmSubmitButton>
                        </form>
                      )}
                    </div>
                  )}
                  {event.status !== "closed" && category.state === "open" && (
                    <Disclosure summary="Editar categoria" plain>
                      <form action={updateCategory.bind(null, eventId, category.id)} className="form-grid cols-3">
                        <Field label="Divisão" name="division" defaultValue={category.division} required minLength={2} maxLength={80} />
                        <Field label="Nome" name="name" defaultValue={category.name} required minLength={2} maxLength={120} />
                        <Field label="Ordem" name="sortOrder" type="number" defaultValue={String(category.sortOrder)} min={0} max={9999} required inputMode="numeric" />
                        <div className="form-actions">
                          <SubmitButton variant="secondary" leadingIcon={RiSaveLine} pendingLabel="Salvando...">
                            Salvar categoria
                          </SubmitButton>
                        </div>
                      </form>
                    </Disclosure>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">
            <RiArchiveLine aria-hidden />
            <strong>Nenhuma categoria cadastrada.</strong>
            <span>Confirme a lista oficial antes de adicioná-las.</span>
          </div>
        )}
        {event.status !== "closed" && (
          <>
            <h3 className="section-subtitle">Adicionar categoria</h3>
            <form action={createCategory.bind(null, eventId)} className="form-grid cols-3">
              <Field label="Divisão" name="division" required placeholder="Ex.: Classic Physique" />
              <Field label="Nome" name="name" required placeholder="Ex.: Estreantes" />
              <div className="form-actions">
                <SubmitButton variant="secondary" leadingIcon={RiAddLine} pendingLabel="Adicionando...">
                  Adicionar categoria
                </SubmitButton>
              </div>
            </form>
          </>
        )}
      </section>

      <section className="panel mt-4">
        <div className="panel-head">
          <h2 className="panel-title">
            <RiTeamLine className="size-5 text-text-secondary" aria-hidden />
            Equipe e permissões
          </h2>
          <StatusPill>{team.length} vínculo(s)</StatusPill>
        </div>
        <p className="panel-desc">Cada pessoa usa sua própria conta. Compartilhe a senha inicial por um canal seguro.</p>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nome</th>
                <th>E-mail</th>
                <th>Papel</th>
                <th>Situação</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {team.map((member) => (
                <tr key={`${member.userId}-${member.role}`}>
                  <td className="cell-strong">{member.name}{member.isDeveloper ? " · desenvolvedor" : ""}</td>
                  <td className="cell-muted">{member.username}</td>
                  <td>{roleLabels[member.role] ?? member.role}</td>
                  <td>
                    {!member.accountActive ? (
                      <StatusPill tone="is-danger">Conta desativada</StatusPill>
                    ) : member.active ? (
                      <StatusPill tone="is-ok">Ativo</StatusPill>
                    ) : (
                      <StatusPill>Revogado</StatusPill>
                    )}
                  </td>
                  <td>
                    {member.active && (
                      <form action={revokeEventRole.bind(null, eventId, member.userId, member.role)}>
                        <ConfirmSubmitButton
                          variant="ghost"
                          size="small"
                          className="h-9 rounded-lg px-2.5"
                          pendingLabel="Revogando..."
                          message={`Revogar o papel de ${roleLabels[member.role] ?? member.role} de ${member.name} neste evento?`}
                        >
                          Revogar
                        </ConfirmSubmitButton>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
              {!team.length && (
                <tr>
                  <td colSpan={5} className="cell-muted">Nenhuma pessoa com acesso a este evento ainda.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-4 grid gap-3">
          <Disclosure summary="Ativar ou desativar contas">
            <p className="muted m-0">
              Desativar encerra as sessões da pessoa e bloqueia o acesso em todos os eventos. O histórico permanece registrado.
            </p>
            <div className="grid gap-2">
              {accountMembers.map((member) => (
                <form key={member.userId} action={setTeamUserActive.bind(null, eventId, member.userId, !member.accountActive)}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-separator-border bg-background-primary-default px-3 py-2">
                  <span className="text-body-medium text-text-primary">{member.name} — <span className="text-text-secondary">{member.username}</span></span>
                  {member.accountActive ? (
                    <ConfirmSubmitButton
                      variant="secondary"
                      size="small"
                      className="h-9 rounded-lg px-2.5"
                      pendingLabel="Desativando..."
                      message={`Desativar a conta de ${member.name}? As sessões abertas serão encerradas e o acesso bloqueado em todos os eventos.`}
                    >
                      Desativar conta
                    </ConfirmSubmitButton>
                  ) : (
                    <SubmitButton variant="secondary" size="small" className="h-9 rounded-lg px-2.5" pendingLabel="Reativando...">
                      Reativar conta
                    </SubmitButton>
                  )}
                </form>
              ))}
              {!accountMembers.length && <p className="muted m-0">Nenhuma outra conta vinculada a este evento.</p>}
            </div>
          </Disclosure>

          <Disclosure summary="Redefinir senha de alguém da equipe">
            <p className="muted m-0">
              A senha temporária encerra as sessões anteriores. No próximo acesso, a pessoa terá de escolher outra senha.
            </p>
            {resetMembers.length ? (
              <div className="action-grid">
                {resetMembers.map((member) => (
                  <div className="action-card" key={member.userId}>
                    <p className="action-card-title inline-flex items-center gap-1.5">
                      <RiKey2Line className="size-4 text-text-secondary" aria-hidden />
                      {member.name} — {member.username}
                    </p>
                    <form action={resetTeamPassword.bind(null, eventId, member.userId)}>
                      <Field label="Nova senha temporária" name="password" type="password" minLength={6} maxLength={256} required autoComplete="new-password" />
                      <Field label="Motivo da redefinição" name="reason" minLength={10} maxLength={500} required />
                      <ConfirmSubmitButton
                        variant="secondary"
                        className="h-11 justify-self-start"
                        pendingLabel="Redefinindo..."
                        message={`Redefinir a senha de ${member.name}? As sessões atuais dessa pessoa serão encerradas.`}
                      >
                        Redefinir acesso
                      </ConfirmSubmitButton>
                    </form>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted m-0">Nenhuma conta ativa elegível para redefinição.</p>
            )}
          </Disclosure>
        </div>

        <div className="mt-4 grid gap-5 xl:grid-cols-2 xl:items-start">
          <div>
            <h3 className="section-subtitle">
              <RiShieldUserLine className="mr-1.5 inline size-4 text-text-secondary" aria-hidden />
              Dar acesso a alguém já cadastrado
            </h3>
            <form action={grantEventRole.bind(null, eventId)} className="form-grid cols-2">
              <SelectField label="Usuário" name="userId" options={userOptions} required placeholder="Selecione a pessoa" />
              <SelectField label="Papel" name="role" options={roleOptions} defaultValue="credentialing" />
              <div className="form-actions">
                <SubmitButton variant="secondary" leadingIcon={RiShieldUserLine} pendingLabel="Liberando...">
                  Dar acesso ao evento
                </SubmitButton>
              </div>
            </form>
          </div>
          <div>
            <h3 className="section-subtitle">
              <RiUserAddLine className="mr-1.5 inline size-4 text-text-secondary" aria-hidden />
              Cadastrar novo usuário
            </h3>
            <form action={createTeamUser.bind(null, eventId)} className="form-grid cols-2">
              <Field label="Nome" name="displayName" required minLength={3} />
              <Field label="E-mail" name="username" type="email" required />
              <Field label="Senha inicial (mínimo 6 caracteres)" name="password" type="password" minLength={6} required autoComplete="new-password" />
              <SelectField label="Papel" name="role" options={roleOptions} defaultValue="credentialing" />
              <div className="form-actions">
                <SubmitButton variant="secondary" leadingIcon={RiUserAddLine} pendingLabel="Adicionando...">
                  Adicionar à equipe
                </SubmitButton>
              </div>
            </form>
          </div>
        </div>
      </section>
    </>
  );
}
