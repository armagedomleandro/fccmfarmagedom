"use client";

import { useState } from "react";
import { recordWeighin } from "@/modules/weighin/actions";

export function WeighinForm({ eventId, registrationId }: { eventId: string; registrationId: string }) {
  const [decision, setDecision] = useState("fit");
  return <form action={recordWeighin.bind(null, eventId)} className="data-form">
    <input type="hidden" name="registrationId" value={registrationId} />
    <label>Peso (kg)<input name="weight" type="number" step="0.01" min="1" max="500" required={decision !== "withdrawn"} /></label>
    <label>Altura (cm)<input name="height" type="number" step="0.1" min="1" max="300" required={decision !== "withdrawn"} /></label>
    <label>Decisão<select name="decision" value={decision} onChange={(event) => setDecision(event.target.value)}>
      <option value="fit">Apto</option><option value="rejected">Reprovado</option><option value="withdrawn">Desistente</option>
    </select></label>
    <label>Número (somente se apto)<input name="bib" type="number" min="1" max="99999"
      required={decision === "fit"} disabled={decision !== "fit"} /></label>
    <label>Justificativa {decision === "fit" ? "(se fora do prazo)" : "(obrigatória)"}
      <input name="reason" minLength={10} maxLength={500} required={decision !== "fit"} /></label>
    <button>Registrar pesagem</button>
  </form>;
}
