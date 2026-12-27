"use client";

import { useState } from "react";
import { recordWeighin } from "@/modules/weighin/actions";

export function WeighinForm({ eventId, registrationId, canReconcile, outsideWindow, paperRange }: {
  eventId: string; registrationId: string; canReconcile: boolean; outsideWindow: boolean; paperRange: string | null;
}) {
  const [decision, setDecision] = useState("fit");
  const [source, setSource] = useState("online");
  return <form action={recordWeighin.bind(null, eventId)} className="data-form">
    <input type="hidden" name="registrationId" value={registrationId} />
    {canReconcile ? <label>Origem<select name="source" value={source} onChange={(event) => setSource(event.target.value)}>
      <option value="online">Pesagem no sistema</option><option value="paper">Conciliação de ficha em papel</option>
    </select></label> : <input type="hidden" name="source" value="online" />}
    {source === "paper" && <label>Referência da ficha em papel<input name="paperReference" required minLength={3} maxLength={160} placeholder="Ex.: ficha 12 da pasta de contingência" /></label>}
    {source === "paper" && <p className="muted">Números reservados para fichas em papel: {paperRange ?? "configure o intervalo no evento antes de registrar atletas aptos"}.</p>}
    <label>Peso (kg)<input name="weight" type="number" step="0.01" min="1" max="500" required={decision !== "withdrawn"} /></label>
    <label>Altura (cm)<input name="height" type="number" step="0.1" min="1" max="300" required={decision !== "withdrawn"} /></label>
    <label>Decisão<select name="decision" value={decision} onChange={(event) => setDecision(event.target.value)}>
      <option value="fit">Apto</option><option value="rejected">Reprovado</option><option value="withdrawn">Desistente</option>
    </select></label>
    <label>Número (somente se apto)<input name="bib" type="number" min="1" max="99999"
      required={decision === "fit"} disabled={decision !== "fit"} /></label>
    <label>Justificativa {decision === "fit" ? "(se fora do prazo)" : "(obrigatória)"}
      <input name="reason" minLength={10} maxLength={500} required={decision !== "fit" || outsideWindow} /></label>
    <button>Registrar pesagem</button>
  </form>;
}
