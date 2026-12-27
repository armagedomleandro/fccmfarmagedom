import { and, eq, inArray, or } from "drizzle-orm";
import { notFound } from "next/navigation";
import { RiDraftLine, RiLockUnlockLine, RiSendPlane2Line } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, eventRoles, judgeScores, registrations, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { reopenJudgeScores, saveScores } from "@/modules/scoring/actions";
import { PageHeader } from "@/components/ui/page-header";
import { Field } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { StatusPill } from "@/components/ui/status-pill";
import { LiveScores } from "./live-scores";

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

  return (
    <>
      <PageHeader
        eyebrow={category.division}
        title={category.name}
        subtitle="Rascunhos são privados. Pontuações enviadas ficam visíveis para os demais juízes e para a coordenação."
        actions={
          <StatusPill tone={category.state === "open" ? "is-ok" : "is-info"}>
            {category.state === "open" ? "Categoria aberta" : "Categoria fechada"}
          </StatusPill>
        }
      />

      <section className="panel">
        <div className="panel-head">
          <h2 className="panel-title">Notas da categoria</h2>
          <StatusPill tone={ownSubmitted ? "is-ok" : canScore ? "is-warn" : ""}>
            {ownSubmitted ? "Sua nota foi enviada" : canScore ? "Aguardando sua nota" : "Somente leitura"}
          </StatusPill>
        </div>
        <form action={saveScores.bind(null, eventId, categoryId)}>
          <LiveScores
            eventId={eventId}
            categoryId={categoryId}
            entries={entries}
            ownScores={scores.filter((score) => score.judgeId === user.id)}
            initialScores={scores.filter((score) => score.state === "submitted")}
            judgeId={judgeRole ? user.id : ""}
            canScore={canScore}
          />
          {canScore && entries.length > 0 && (
            <div className="score-actions">
              <SubmitButton
                name="intent"
                value="draft"
                variant="secondary"
                leadingIcon={RiDraftLine}
                pendingLabel="Salvando rascunho..."
                keepEnabled
              >
                Salvar rascunho
              </SubmitButton>
              <SubmitButton
                name="intent"
                value="submit"
                leadingIcon={RiSendPlane2Line}
                pendingLabel="Enviando..."
                keepEnabled
                className="w-full sm:w-auto"
              >
                Enviar pontuação
              </SubmitButton>
            </div>
          )}
          {ownSubmitted && (
            <p className="form-notice is-ok mt-3" role="status">
              Sua pontuação foi enviada e está bloqueada.
            </p>
          )}
        </form>
      </section>

      {canReopen && submittedJudges.length > 0 && (
        <section className="panel mt-4">
          <div className="panel-head">
            <h2 className="panel-title">
              <RiLockUnlockLine className="size-5 text-text-secondary" aria-hidden />
              Reabrir pontuação
            </h2>
          </div>
          <p className="panel-desc">A correção exige um motivo; a pontuação anterior permanece na auditoria.</p>
          <div className="grid gap-3">
            {submittedJudges.map(([judgeId, name]) => (
              <form className="reopen-form" key={judgeId} action={reopenJudgeScores.bind(null, eventId, categoryId, judgeId)}>
                <Field
                  label={`Reabrir pontuação de ${name}`}
                  name="reason"
                  minLength={10}
                  maxLength={500}
                  required
                  placeholder="Motivo da reabertura"
                />
                <ConfirmSubmitButton
                  variant="secondary"
                  className="justify-self-start"
                  pendingLabel="Reabrindo..."
                  message={`Reabrir a pontuação enviada por ${name}? A pontuação anterior permanece registrada na auditoria.`}
                >
                  Reabrir
                </ConfirmSubmitButton>
              </form>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
