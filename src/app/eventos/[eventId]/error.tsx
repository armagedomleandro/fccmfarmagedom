"use client";

export default function EventError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="content"><p className="eyebrow">Não foi possível concluir</p><h1>Revise os dados e tente novamente</h1>
    <p className="muted">Se o problema continuar, peça ajuda à administração do evento. Nenhuma alteração parcial deve ser considerada confirmada.</p>
    <button className="primary-button" onClick={reset}>Voltar à tela</button></main>;
}
