"use client";

import { useEffect, useState } from "react";
import { RiScales3Line } from "@remixicon/react";
import { animate } from "animejs";
import { recordWeighin } from "@/modules/weighin/actions";
import { Field, SelectField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { useAnimeScope, prefersReducedMotion, type Scope } from "@/components/motion/use-anime-scope";
import { cx } from "@/utils/cx";

const sourceOptions = [
  { value: "online", label: "Pesagem no sistema" },
  { value: "paper", label: "Conciliação de ficha em papel" },
];

const decisionOptions = [
  { value: "fit", label: "Apto" },
  { value: "rejected", label: "Reprovado" },
  { value: "withdrawn", label: "Desistente" },
];

export function WeighinForm({ eventId, registrationId, canReconcile, outsideWindow, paperRange }: {
  eventId: string; registrationId: string; canReconcile: boolean; outsideWindow: boolean; paperRange: string | null;
}) {
  const [decision, setDecision] = useState("fit");
  const [source, setSource] = useState("online");
  const [bib, setBib] = useState("");

  // Anime.js scope: pop the bib plate whenever a number is typed for an "Apto" decision.
  const { rootRef, scopeRef } = useAnimeScope<HTMLFormElement>((scope: Scope) => {
    scope.add("pop", () => {
      const plate = rootRef.current?.querySelector<HTMLElement>(".bib-preview");
      if (!plate || prefersReducedMotion()) return;
      animate(plate, { scale: [0.86, 1], duration: 220, ease: "outBack(1.6)" });
    });
  });

  useEffect(() => {
    if (decision !== "fit" || bib.trim() === "") return;
    const scope = scopeRef.current;
    const pop = scope?.methods?.pop;
    if (typeof pop === "function") pop();
  }, [bib, decision, scopeRef]);

  return (
    <form ref={rootRef} action={recordWeighin.bind(null, eventId)} className="grid gap-3.5">
      <input type="hidden" name="registrationId" value={registrationId} />
      <div className="form-grid cols-2">
        {canReconcile ? (
          <SelectField label="Origem" name="source" options={sourceOptions} value={source} onChange={setSource} />
        ) : (
          <input type="hidden" name="source" value="online" />
        )}
        {source === "paper" && (
          <Field
            label="Referência da ficha em papel"
            name="paperReference"
            required
            minLength={3}
            maxLength={160}
            placeholder="Ex.: ficha 12 da pasta de contingência"
          />
        )}
      </div>
      {source === "paper" && (
        <p className="form-notice m-0">
          <span>
            Números reservados para fichas em papel:{" "}
            <strong>{paperRange ?? "configure o intervalo no evento antes de registrar atletas aptos"}</strong>.
          </span>
        </p>
      )}
      <div className="form-grid cols-2">
        <Field label="Peso (kg)" name="weight" type="number" step="0.01" min={1} max={500} required={decision !== "withdrawn"} inputMode="decimal" />
        <Field label="Altura (cm)" name="height" type="number" step="0.1" min={1} max={300} required={decision !== "withdrawn"} inputMode="decimal" />
        <SelectField label="Decisão" name="decision" options={decisionOptions} value={decision} onChange={setDecision} />
        <div className="bib-field-row">
          <Field
            label="Número (somente se apto)"
            name="bib"
            type="number"
            min={1}
            max={99999}
            required={decision === "fit"}
            isDisabled={decision !== "fit"}
            value={bib}
            onChange={setBib}
            inputMode="numeric"
          />
          <div className={cx("bib-preview", decision === "fit" && bib.trim() !== "" && "is-visible")} aria-hidden>
            <span>Número</span>
            <strong>{bib.trim() || "—"}</strong>
          </div>
        </div>
        <div className="full-span">
          <Field
            label={`Justificativa ${decision === "fit" ? "(se fora do prazo)" : "(obrigatória)"}`}
            name="reason"
            minLength={10}
            maxLength={500}
            required={decision !== "fit" || outsideWindow}
          />
        </div>
      </div>
      <div className="form-actions">
        <SubmitButton leadingIcon={RiScales3Line} pendingLabel="Registrando...">
          Registrar pesagem
        </SubmitButton>
        {decision === "fit" && source === "online" && (
          <span className="muted">O número é único neste evento e fica bloqueado após o registro.</span>
        )}
      </div>
    </form>
  );
}
