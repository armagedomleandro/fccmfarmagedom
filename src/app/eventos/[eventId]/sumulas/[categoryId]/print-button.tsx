"use client";

import { RiPrinterLine } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";

export function PrintButton() {
  return (
    <Button
      type="button"
      variant="primary"
      leadingIcon={RiPrinterLine}
      className="h-11 rounded-xl px-4"
      onClick={() => window.print()}
    >
      Imprimir / salvar PDF
    </Button>
  );
}
