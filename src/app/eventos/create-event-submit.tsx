"use client";

import { RiTrophyLine } from "@remixicon/react";
import { SubmitButton } from "@/components/ui/submit-button";

export function CreateEventSubmit() {
  return (
    <SubmitButton leadingIcon={RiTrophyLine} pendingLabel="Criando...">
      Criar evento
    </SubmitButton>
  );
}
