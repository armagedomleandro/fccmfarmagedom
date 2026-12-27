"use client";

import { useEffect, useRef, useState } from "react";

type Address = { street: string; number: string; complement: string; neighborhood: string; city: string; state: string };
const empty: Address = { street: "", number: "", complement: "", neighborhood: "", city: "", state: "" };

export function AddressFields() {
  const [cep, setCep] = useState("");
  const [address, setAddress] = useState(empty);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const cepRef = useRef<HTMLInputElement>(null);
  const numberRef = useRef<HTMLInputElement>(null);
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
        if (document.activeElement === cepRef.current) numberRef.current?.focus();
      } catch {
        if (!controller.signal.aborted) setMessage("Consulta indisponível. Preencha o endereço manualmente.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void lookup();
    return () => { controller.abort(); };
  }, [cep]);
  const field = (name: keyof Address, label: string, maxLength: number) =>
    <label key={name}>{label}<input name={`address-${name}`} value={address[name]} maxLength={maxLength}
      ref={name === "number" ? numberRef : undefined}
      onChange={(event) => setAddress((current) => ({ ...current, [name]: event.target.value }))} /></label>;
  return <fieldset className="address-fields"><legend>Endereço do atleta (opcional)</legend>
    <label>CEP {loading && <span className="muted">Consultando…</span>}
      <input ref={cepRef} name="address-cep" inputMode="numeric" autoComplete="postal-code"
        value={cep} maxLength={9} placeholder="00000-000"
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 8);
          setCep(digits.length > 5 ? `${digits.slice(0, 5)}-${digits.slice(5)}` : digits);
          setMessage("");
          setLoading(false);
        }} /></label>
    {field("street", "Logradouro", 160)}
    {field("number", "Número", 20)}
    {field("complement", "Complemento", 80)}
    {field("neighborhood", "Bairro", 100)}
    {field("city", "Cidade", 100)}
    <label>UF<input name="address-state" value={address.state} maxLength={2} autoCapitalize="characters"
      onChange={(event) => setAddress((current) => ({ ...current, state: event.target.value.toUpperCase() }))} /></label>
    <p className="address-help" role="status" aria-live="polite">{message || "Preencha manualmente se o CEP não localizar a rua."}</p>
  </fieldset>;
}
