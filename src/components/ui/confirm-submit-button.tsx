"use client";

import type { ComponentProps } from "react";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * SubmitButton that asks for native confirmation before running a destructive
 * server action. Cancelling the dialog prevents the submit.
 */
export function ConfirmSubmitButton({
  message,
  onClick,
  ...props
}: ComponentProps<typeof SubmitButton> & { message: string }) {
  return (
    <SubmitButton
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (!window.confirm(message)) event.preventDefault();
      }}
    />
  );
}
