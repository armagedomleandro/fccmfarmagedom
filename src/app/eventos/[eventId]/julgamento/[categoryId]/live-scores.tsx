"use client";

import { useEffect, useState } from "react";
import { RiRefreshLine } from "@remixicon/react";
import { Field } from "@/components/ui/form";

type Entry = { id: string; bib: number | null; name: string };
type Score = { entryId: string; judgeId: string; judge: string; score: string | null };

export function LiveScores({ eventId, categoryId, entries, ownScores, initialScores, judgeId, canScore }: {
  eventId: string; categoryId: string; entries: Entry[]; ownScores: Score[];
  initialScores: Score[]; judgeId: string; canScore: boolean;
}) {
  const [submitted, setSubmitted] = useState(initialScores);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let pending: AbortController | null = null;
    let stopped = false;
    async function refresh() {
      if (document.hidden || pending) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch(`/api/eventos/${eventId}/julgamento/${categoryId}/notas`, {
          cache: "no-store", signal: controller.signal, credentials: "same-origin",
        });
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) throw new Error("Consulta indisponível");
        const data: unknown = await response.json();
        if (!data || typeof data !== "object" || !("scores" in data) || !Array.isArray(data.scores)) throw new Error("Resposta inválida");
        const next = data.scores.filter((item): item is Score =>
          item !== null && typeof item === "object" && typeof item.entryId === "string" &&
          typeof item.judgeId === "string" && typeof item.judge === "string" &&
          (item.score === null || typeof item.score === "string"));
        if (!stopped) { setSubmitted(next); setError(false); }
      } catch {
        if (!stopped && !controller.signal.aborted) setError(true);
      } finally {
        if (pending === controller) pending = null;
      }
    }
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 4000);
    return () => { stopped = true; window.clearInterval(timer); pending?.abort(); };
  }, [eventId, categoryId, retry]);

  return (
    <>
      {error && (
        <p role="status" className="form-error">
          Não foi possível atualizar as notas.
          <button type="button" className="text-button" onClick={() => setRetry((value) => value + 1)}>
            <RiRefreshLine className="size-4" aria-hidden />
            Tentar novamente
          </button>
        </p>
      )}
      {entries.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nº</th>
                <th>Atleta</th>
                <th>Minha pontuação</th>
                <th>Enviadas por outros juízes</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const own = ownScores.find((score) => score.entryId === entry.id);
                const others = submitted.filter((score) => score.entryId === entry.id && score.judgeId !== judgeId);
                return (
                  <tr key={entry.id}>
                    <td className="cell-num">{entry.bib ?? "—"}</td>
                    <td className="cell-strong">{entry.name}</td>
                    <td>
                      {judgeId ? (
                        canScore ? (
                          <Field
                            name={`score-${entry.id}`}
                            defaultValue={own?.score ?? ""}
                            inputMode="decimal"
                            pattern="[0-9]{1,4}([.,][0-9]{1,2})?"
                            aria-label={`Pontuação de ${entry.name}`}
                            className="score-field"
                            fieldClassName="score-shell"
                          />
                        ) : (
                          own?.score ?? "-"
                        )
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="cell-muted">
                      {others.length ? others.map((score) => `${score.judge}: ${score.score}`).join(" · ") : "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state">
          <strong>Nenhum atleta apto nesta categoria.</strong>
          <span>Somente atletas confirmados e considerados aptos na pesagem aparecem para pontuação.</span>
        </div>
      )}
    </>
  );
}
