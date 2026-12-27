import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RiDownloadLine, RiFileCheckLine, RiHistoryLine, RiLockUnlockLine, RiSaveLine } from "@remixicon/react";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, eventRoles, judgeScores, registrations, sheetVersions, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { canonicalJson } from "@/lib/canonical-json";
import { formatDate } from "@/lib/dates";
import { closeSheet, reopenSheet, type SheetSnapshot } from "@/modules/sheets/actions";
import { ButtonLink } from "@/components/base/buttons/button";
import { Field } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { ConfirmSubmitButton } from "@/components/ui/confirm-submit-button";
import { StatusPill } from "@/components/ui/status-pill";
import { cx } from "@/utils/cx";
import { PrintButton } from "./print-button";

export default async function SheetPreview({ params, searchParams }: {
  params: Promise<{ eventId: string; categoryId: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { eventId, categoryId } = await params;
  const { version: requestedVersion } = await searchParams;
  const { event, user, roles } = await requireEvent(eventId, ["admin", "judge", "coordination"]);
  const db = database();
  const [category] = await db.select().from(categories)
    .where(and(eq(categories.id, categoryId), eq(categories.eventId, eventId))).limit(1);
  if (!category) notFound();
  const versions = await db.select().from(sheetVersions)
    .where(and(eq(sheetVersions.eventId, eventId), eq(sheetVersions.categoryId, categoryId)))
    .orderBy(desc(sheetVersions.version));
  const versionNumber = requestedVersion ? Number(requestedVersion) : null;
  if (requestedVersion && (!Number.isSafeInteger(versionNumber) || versionNumber! <= 0)) notFound();
  const selected = requestedVersion ? versions.find((item) => item.version === versionNumber) :
    category.state === "closed" ? versions[0] : undefined;
  if (requestedVersion && !selected) notFound();
  if (category.state === "closed" && !selected) throw new Error("Súmula fechada sem versão registrada.");
  const snapshot = selected?.snapshot as SheetSnapshot | undefined;
  if (selected && (!snapshot || !Array.isArray(snapshot.rows) ||
    createHash("sha256").update(canonicalJson(snapshot)).digest("hex") !== selected.contentHash)) {
    throw new Error("A versão da súmula não passou na verificação de integridade.");
  }
  const liveRows = snapshot ? [] : await db.select({ entryId: categoryEntries.id, bib: registrations.bibNumber,
    name: athletes.fullName, trainerName: registrations.trainerName }).from(categoryEntries)
    .innerJoin(registrations, eq(registrations.id, categoryEntries.registrationId))
    .innerJoin(athletes, eq(athletes.id, registrations.athleteId))
    .where(and(eq(categoryEntries.eventId, eventId), eq(categoryEntries.categoryId, categoryId),
      eq(registrations.state, "confirmed"), eq(registrations.weighinState, "fit"), isNotNull(registrations.bibNumber)))
    .orderBy(registrations.bibNumber);
  const rows = snapshot?.rows ?? liveRows.map((row) => ({ entryId: row.entryId, bib: row.bib!,
    name: row.name, trainerName: row.trainerName ?? "", points: "" }));
  const judges = !selected && rows.length ? await db.select({ id: eventRoles.userId }).from(eventRoles)
    .innerJoin(users, eq(users.id, eventRoles.userId))
    .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.role, "judge"),
      eq(eventRoles.active, true), eq(users.active, true))) : [];
  const submitted = !selected && rows.length ? await db.select({ entryId: judgeScores.entryId,
    judgeId: judgeScores.judgeUserId, score: judgeScores.score }).from(judgeScores)
    .where(and(eq(judgeScores.eventId, eventId), eq(judgeScores.categoryId, categoryId),
      eq(judgeScores.state, "submitted"), inArray(judgeScores.entryId, rows.map((row) => row.entryId)))) : [];
  const judgeIds = new Set(judges.map((judge) => judge.id));
  const completeRows = rows.filter((row) => new Set(submitted.filter((score) =>
    score.entryId === row.entryId && judgeIds.has(score.judgeId) && score.score !== null)
    .map((score) => score.judgeId)).size === 5).length;
  const judgingReady = judges.length === 5 && rows.length > 0 && completeRows === rows.length;
  const canManage = user.isDeveloper || roles.includes("admin") || roles.includes("coordination");
  const latestPoints = versions[0]?.snapshot as SheetSnapshot | undefined;
  const printableEvent = snapshot?.event ?? event;
  const printableCategory = snapshot?.category ?? category;
  const generatedAt = snapshot?.generatedAt ?? new Date().toISOString();
  return <>
    <div className="sheet-actions">
      <p>
        {selected
          ? `Súmula fechada · versão ${selected.version}`
          : `Prévia para conferência · ${rows.length} atleta(s)`}
      </p>
      <div className="sheet-actions-group">
        <ButtonLink
          href={`/eventos/${eventId}/sumulas/${categoryId}/pdf${selected ? `?version=${selected.version}` : ""}`}
          variant="secondary"
          leadingIcon={RiDownloadLine}
          className="h-11 rounded-xl px-3.5"
        >
          Baixar PDF da súmula
        </ButtonLink>
        <PrintButton />
      </div>
    </div>
    <div className="sheet-preview-scroll">
      <article className="sheet-paper">
        <div className="sheet-heading">
          <p>SÚMULA</p>
          <h1>{printableEvent.name}</h1>
          <h2>CATEGORIA: {printableCategory.division} · {printableCategory.name}</h2>
        </div>
        <div className="sheet-meta">
          <span>DATA: {formatDate(printableEvent.startsOn, printableEvent.timezone)}</span>
          <span>ÁRBITRO: ____________________</span>
          <span>ASS.: ____________________</span>
        </div>
        <table className="sheet-table">
          <thead>
            <tr><th>Nº</th><th>NOME DO ATLETA</th><th>TREINADOR</th><th>PONTUAÇÃO</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.entryId}><td>{row.bib}</td><td>{row.name}</td><td>{row.trainerName}</td><td>{row.points}</td></tr>
            ))}
          </tbody>
        </table>
        <footer>
          {selected
            ? `Versão ${selected.version} · SHA-256: ${selected.contentHash.slice(0, 16)}`
            : "PRÉVIA — NÃO É RESULTADO OFICIAL"} · {new Date(generatedAt).toLocaleString("pt-BR", { timeZone: printableEvent.timezone })}
        </footer>
      </article>
    </div>

    <div className="sheet-management">
      {versions.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">
              <RiHistoryLine className="size-5 text-text-secondary" aria-hidden />
              Histórico de versões
            </h2>
            <StatusPill>{versions.length} versão(ões)</StatusPill>
          </div>
          <p className="panel-desc">As versões fechadas preservam a pontuação registrada naquele momento.</p>
          <nav className="quick-links" aria-label="Versões da súmula">
            <Link
              className={cx("quick-link", !requestedVersion && "is-current")}
              href={`/eventos/${eventId}/sumulas/${categoryId}`}
              aria-current={!requestedVersion ? "page" : undefined}
            >
              Versão atual / prévia
            </Link>
            {versions.map((item) => (
              <Link
                key={item.id}
                className={cx("quick-link", requestedVersion === String(item.version) && "is-current")}
                href={`/eventos/${eventId}/sumulas/${categoryId}?version=${item.version}`}
                aria-current={requestedVersion === String(item.version) ? "page" : undefined}
              >
                Versão {item.version}
              </Link>
            ))}
          </nav>
        </section>
      )}

      {canManage && !requestedVersion && category.state === "closed" && (
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">
              <RiLockUnlockLine className="size-5 text-text-secondary" aria-hidden />
              Reabrir súmula
            </h2>
          </div>
          <p className="panel-desc">A versão fechada permanece no histórico. Informe por que é necessário corrigir a categoria.</p>
          <form className="reopen-form" action={reopenSheet.bind(null, eventId, categoryId)}>
            <Field
              label="Justificativa da reabertura"
              name="reason"
              required
              minLength={10}
              maxLength={500}
              placeholder="Ex.: correção de pontuação lançada com erro de digitação"
            />
            <ConfirmSubmitButton
              variant="secondary"
              className="justify-self-start"
              leadingIcon={RiLockUnlockLine}
              pendingLabel="Reabrindo..."
              message="Reabrir esta súmula para correção? A versão fechada permanece no histórico."
            >
              Reabrir para correção
            </ConfirmSubmitButton>
          </form>
        </section>
      )}

      {canManage && !selected && category.state !== "archived" && rows.length > 0 && (
        <section className="panel">
          <div className="panel-head">
            <h2 className="panel-title">
              <RiFileCheckLine className="size-5 text-text-secondary" aria-hidden />
              Fechar súmula
            </h2>
            <StatusPill tone={judgingReady ? "is-ok" : "is-warn"}>
              {judgingReady ? "Pronta para fechar" : "Aguardando notas"}
            </StatusPill>
          </div>
          <p className="panel-desc">
            Juízes ativos: {judges.length}/5. Atletas com as cinco notas enviadas: {completeRows}/{rows.length}.
            A coordenação informa a pontuação final de cada atleta. O cálculo e o desempate ainda dependem do
            regulamento oficial; o sistema não os determina automaticamente.
          </p>
          <form action={closeSheet.bind(null, eventId, categoryId)}>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Nº</th><th>Atleta</th><th>Pontuação final</th></tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.entryId}>
                      <td className="cell-num">{row.bib}</td>
                      <td className="cell-strong">{row.name}</td>
                      <td>
                        <Field
                          name={`points-${row.entryId}`}
                          defaultValue={latestPoints?.rows.find((old) => old.entryId === row.entryId)?.points ?? ""}
                          inputMode="decimal"
                          pattern="[0-9]{1,4}([.,][0-9]{1,2})?"
                          required
                          aria-label={`Pontuação final de ${row.name}`}
                          className="score-field"
                          fieldClassName="score-shell"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="score-actions">
              <SubmitButton
                leadingIcon={RiSaveLine}
                pendingLabel="Fechando versão..."
                disabled={!judgingReady}
                className="w-full sm:w-auto"
              >
                Confirmar pontuação e fechar versão {versions.length + 1}
              </SubmitButton>
              {!judgingReady && (
                <span className="muted">
                  O fechamento é liberado quando há 5 juízes ativos e todas as notas enviadas.
                </span>
              )}
            </div>
          </form>
        </section>
      )}
    </div>
  </>;
}
