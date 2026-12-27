"use client";

import { RiErrorWarningLine, RiRefreshLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { PageHeader } from "@/components/ui/page-header";

export default function EventError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <PageHeader
        eyebrow="Não foi possível concluir"
        title="Revise os dados e tente novamente"
        subtitle="Se o problema continuar, peça ajuda à administração do evento. Nenhuma alteração parcial deve ser considerada confirmada."
      />
      <div className="empty-state">
        <RiErrorWarningLine aria-hidden />
        <strong>A operação foi interrompida.</strong>
        <span>Você pode voltar à tela anterior e enviar os dados novamente.</span>
        <Button leadingIcon={RiRefreshLine} className="mt-2 h-11 rounded-xl px-4" onClick={reset}>
          Voltar à tela
        </Button>
      </div>
    </>
  );
}
