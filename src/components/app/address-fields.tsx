"use client";

import { useEffect, useRef, useState } from "react";
import { RiMapPinLine } from "@remixicon/react";
import { Field } from "@/components/ui/form";

type Address = { street: string; number: string; complement: string; neighborhood: string; city: string; state: string };
const empty: Address = { street: "", number: "", complement: "", neighborhood: "", city: "", state: "" };

export function AddressFields() {
  const [cep, setCep] = useState("");
  const [address, setAddress] = useState(empty);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const numberInputRef = useRef<HTMLInputElement>(null);
  const cepGroupRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const digits = cep.replace(/\D/g, "");
    if (digits.length !== 8) return;
    const controller = new AbortController();
    async function lookup() {
      setLoading(true);
      setMessage("");
      try {
        const response = await fetch(`/api/cep/${digits}`, { signal: controller.signal });
        const result: unknown = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok || !result || typeof result !== "object" || !("city" in result) || typeof result.city !== "string") {
          setMessage("CEP não encontrado. Preencha o endereço manualmente.");
          return;
        }
        const record = result as Record<string, unknown>;
        setAddress((current) => ({ ...current,
          street: typeof record.street === "string" ? record.street : current.street,
          neighborhood: typeof record.neighborhood === "string" ? record.neighborhood : current.neighborhood,
          city: typeof record.city === "string" ? record.city : current.city,
          state: typeof record.state === "string" ? record.state : current.state }));
        setMessage("Endereço encontrado. Confira e complete os dados.");
        if (cepGroupRef.current?.contains(document.activeElement)) numberInputRef.current?.focus();
      } catch {
        if (!controller.signal.aborted) setMessage("Consulta indisponível. Preencha o endereço manualmente.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void lookup();
    return () => { controller.abort(); };
  }, [cep]);

  const setField = (name: keyof Address) => (value: string) =>
    setAddress((current) => ({ ...current, [name]: value }));

  return (
    <fieldset className="fieldset-reset full-span">
      <legend className="inline-flex items-center gap-1.5">
        <RiMapPinLine className="size-4 text-text-secondary" aria-hidden />
        Endereço do atleta (opcional)
      </legend>
      <div className="form-grid cols-3">
        <Field
          label={loading ? "CEP · consultando…" : "CEP"}
          name="address-cep"
          inputMode="numeric"
          autoComplete="postal-code"
          value={cep}
          maxLength={9}
          placeholder="00000-000"
          groupRef={cepGroupRef}
          onChange={(value) => {
            const digits = value.replace(/\D/g, "").slice(0, 8);
            setCep(digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits);
            setMessage("");
            setLoading(false);
          }}
        />
        <Field label="Logradouro" name="address-street" value={address.street} maxLength={160} onChange={setField("street")} />
        <Field label="Número" name="address-number" value={address.number} maxLength={20} inputRef={numberInputRef} onChange={setField("number")} />
        <Field label="Complemento" name="address-complement" value={address.complement} maxLength={80} onChange={setField("complement")} />
        <Field label="Bairro" name="address-neighborhood" value={address.neighborhood} maxLength={100} onChange={setField("neighborhood")} />
        <Field label="Cidade" name="address-city" value={address.city} maxLength={100} onChange={setField("city")} />
        <Field
          label="UF"
          name="address-state"
          value={address.state}
          maxLength={2}
          autoCapitalize="characters"
          onChange={(value) => setAddress((current) => ({ ...current, state: value.toUpperCase() }))}
        />
      </div>
      <p className="muted m-0 mt-2" role="status" aria-live="polite">
        {message || "Preencha manualmente se o CEP não localizar a rua."}
      </p>
    </fieldset>
  );
}
