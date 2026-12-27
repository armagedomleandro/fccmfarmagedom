import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { database } from "@/db/client";
import { athletes, categories, categoryEntries, eventRoles, judgeScores, registrations, sheetVersions, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";
import { canonicalJson } from "@/lib/canonical-json";
import { formatDate } from "@/lib/dates";
import { closeSheet, reopenSheet, type SheetSnapshot } from "@/modules/sheets/actions";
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
    <div className="sheet-actions"><p>{selected ? `Súmula fechada · versão ${selected.version}` : `Prévia para conferência · ${rows.length} atleta(s)`}</p><PrintButton /><Link className="text-button" href={`/eventos/${eventId}/sumulas/${categoryId}/pdf${selected ? `?version=${selected.version}` : ""}`}>Baixar PDF da súmula</Link></div>
    <div className="sheet-preview-scroll"><article className="sheet-paper"><div className="sheet-heading"><p>SÚMULA</p><h1>{printableEvent.name}</h1><h2>CATEGORIA: {printableCategory.division} · {printableCategory.name}</h2></div>
      <div className="sheet-meta"><span>DATA: {formatDate(printableEvent.startsOn, printableEvent.timezone)}</span><span>ÁRBITRO: ____________________</span><span>ASS.: ____________________</span></div>
      <table className="sheet-table"><thead><tr><th>Nº</th><th>NOME DO ATLETA</th><th>TREINADOR</th><th>PONTUAÇÃO</th></tr></thead><tbody>
        {rows.map((row) => <tr key={row.entryId}><td>{row.bib}</td><td>{row.name}</td><td>{row.trainerName}</td><td>{row.points}</td></tr>)}
      </tbody></table><footer>{selected ? `Versão ${selected.version} · SHA-256: ${selected.contentHash.slice(0, 16)}` : "PRÉVIA — NÃO É RESULTADO OFICIAL"} · {new Date(generatedAt).toLocaleString("pt-BR", { timeZone: printableEvent.timezone })}</footer></article></div>
    <div className="sheet-management">
      {versions.length > 0 && <section className="panel"><h2>Histórico de versões</h2><p className="muted">As versões fechadas preservam a pontuação registrada naquele momento.</p>
        <div className="quick-links"><Link href={`/eventos/${eventId}/sumulas/${categoryId}`}>Versão atual / prévia</Link>
          {versions.map((item) => <Link key={item.id} href={`/eventos/${eventId}/sumulas/${categoryId}?version=${item.version}`}>Versão {item.version}</Link>)}</div></section>}
      {canManage && !requestedVersion && category.state === "closed" && <section className="panel"><h2>Reabrir súmula</h2><p className="muted">A versão fechada permanece no histórico. Informe por que é necessário corrigir a categoria.</p>
        <form className="reopen-form" action={reopenSheet.bind(null, eventId, categoryId)}><label>Justificativa<input name="reason" required minLength={10} maxLength={500} /></label><button>Reabrir para correção</button></form></section>}
      {canManage && !selected && category.state !== "archived" && rows.length > 0 && <section className="panel"><h2>Fechar súmula</h2>
        <p className="muted">Juízes ativos: {judges.length}/5. Atletas com as cinco notas enviadas: {completeRows}/{rows.length}.</p>
        <p className="muted">A coordenação informa a pontuação final de cada atleta. O cálculo e o desempate ainda dependem do regulamento oficial; o sistema não os determina automaticamente.</p>
        <form action={closeSheet.bind(null, eventId, categoryId)}><div className="table-wrap"><table className="data-table"><thead><tr><th>Nº</th><th>Atleta</th><th>Pontuação final</th></tr></thead><tbody>
          {rows.map((row) => <tr key={row.entryId}><td>{row.bib}</td><td>{row.name}</td><td><input className="score-input" name={`points-${row.entryId}`}
            defaultValue={latestPoints?.rows.find((old) => old.entryId === row.entryId)?.points ?? ""} inputMode="decimal" pattern="[0-9]{1,4}([.,][0-9]{1,2})?" required aria-label={`Pontuação final de ${row.name}`} /></td></tr>)}
        </tbody></table></div><div className="score-actions"><button className="primary-button" type="submit" disabled={!judgingReady}>Confirmar pontuação e fechar versão {versions.length + 1}</button></div></form></section>}
    </div>
  </>;
}
