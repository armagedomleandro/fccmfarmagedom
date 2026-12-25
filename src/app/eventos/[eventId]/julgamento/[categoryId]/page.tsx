import { and, eq, inArray, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, eventRoles, judgeScores, registrations, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { reopenJudgeScores, saveScores } from "@/modules/scoring/actions";

export default async function ScoreCategory({ params }: { params: Promise<{ eventId: string; categoryId: string }> }) {
  const { eventId, categoryId } = await params;
  const { user, roles } = await requireEvent(eventId, ["admin", "coordination", "judge"]);
  const db = database();
  const [category] = await db.select().from(categories).where(and(eq(categories.eventId, eventId), eq(categories.id, categoryId))).limit(1);
  if (!category) notFound();
  const [judgeRole] = await db.select({ userId: eventRoles.userId }).from(eventRoles).where(and(eq(eventRoles.eventId, eventId),
    eq(eventRoles.userId, user.id), eq(eventRoles.role, "judge"), eq(eventRoles.active, true))).limit(1);
  const entries = await db.select({ id: categoryEntries.id, bib: registrations.bibNumber, name: athletes.fullName })
    .from(categoryEntries).innerJoin(registrations, eq(registrations.id, categoryEntries.registrationId))
    .innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.categoryId, categoryId),
      eq(registrations.state, "confirmed"), eq(registrations.weighinState, "fit")))
    .orderBy(registrations.bibNumber);
  const scores = entries.length ? await db.select({ entryId: judgeScores.entryId, judgeId: users.id,
    judge: users.displayName, score: judgeScores.score, state: judgeScores.state })
    .from(judgeScores).innerJoin(users, eq(users.id, judgeScores.judgeUserId))
    .where(and(eq(judgeScores.eventId, eventId), eq(judgeScores.categoryId, categoryId), inArray(judgeScores.entryId, entries.map((e) => e.id)),
      or(eq(judgeScores.state, "submitted"), eq(judgeScores.judgeUserId, user.id)))) : [];
  const submittedJudges = [...new Map(scores.filter((s) => s.state === "submitted").map((s) => [s.judgeId, s.judge])).entries()];
  const ownSubmitted = scores.some((s) => s.judgeId === user.id && s.state === "submitted");
  const canScore = Boolean(judgeRole) && !ownSubmitted && category.state === "open";
  const canReopen = category.state === "open" && (user.isDeveloper || roles.includes("admin") || roles.includes("coordination"));
  return <><p className="eyebrow">{category.division}</p><h1>{category.name}</h1>
    <p className="muted">Rascunhos são privados. Pontuações enviadas ficam visíveis para os demais juízes e para a coordenação.</p>
    <section className="panel"><form action={saveScores.bind(null, eventId, categoryId)}>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Nº</th><th>Atleta</th><th>Minha pontuação</th><th>Enviadas por outros juízes</th></tr></thead><tbody>
        {entries.map((entry) => { const own = scores.find((s) => s.entryId === entry.id && s.judgeId === user.id);
          const others = scores.filter((s) => s.entryId === entry.id && s.judgeId !== user.id && s.state === "submitted");
          return <tr key={entry.id}><td>{entry.bib}</td><td>{entry.name}</td><td>{judgeRole ? (canScore
            ? <input className="score-input" name={`score-${entry.id}`} defaultValue={own?.score ?? ""} inputMode="decimal" pattern="[0-9]{1,4}([.,][0-9]{1,2})?" aria-label={`Pontuação de ${entry.name}`} />
            : own?.score ?? "—") : "—"}</td><td>{others.length ? others.map((s) => `${s.judge}: ${s.score}`).join(" · ") : "—"}</td></tr>;
        })}</tbody></table></div>
      {canScore && entries.length > 0 && <div className="score-actions"><button type="submit" name="intent" value="draft">Salvar rascunho</button><button className="primary-button" type="submit" name="intent" value="submit">Enviar pontuação</button></div>}
      {ownSubmitted && <p className="muted">Sua pontuação foi enviada e está bloqueada.</p>}</form></section>
    {canReopen && submittedJudges.length > 0 && <section className="panel"><h2>Reabrir pontuação</h2><p className="muted">A correção exige um motivo; a pontuação anterior permanece na auditoria.</p>
      {submittedJudges.map(([judgeId, name]) => <form className="reopen-form" key={judgeId} action={reopenJudgeScores.bind(null, eventId, categoryId, judgeId)}>
        <label>{name}<input name="reason" minLength={10} maxLength={500} required placeholder="Motivo da reabertura" /></label><button>Reabrir</button></form>)}</section>}
  </>;
}
