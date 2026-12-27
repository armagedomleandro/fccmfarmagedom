"use client";

import { useActionState } from "react";
import { RiLockLine, RiLockPasswordLine, RiShieldCheckLine } from "@remixicon/react";
import { changePassword, type PasswordState } from "@/modules/auth/actions";
import { Field } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";

const initial: PasswordState = { error: "" };

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, initial);
  return (
    <form action={action} className="grid max-w-md gap-3.5">
      <Field
        name="currentPassword"
        type="password"
        label="Senha atual"
        autoComplete="current-password"
        required
        leadingIcon={RiLockLine}
      />
      <Field
        name="newPassword"
        type="password"
        label="Nova senha (mínimo 6 caracteres)"
        autoComplete="new-password"
        minLength={6}
        maxLength={256}
        required
        leadingIcon={RiLockPasswordLine}
      />
      <Field
        name="confirmPassword"
        type="password"
        label="Confirme a nova senha"
        autoComplete="new-password"
        minLength={6}
        maxLength={256}
        required
        leadingIcon={RiShieldCheckLine}
      />
      <div className="form-actions">
        <SubmitButton pendingLabel="Alterando..." leadingIcon={RiShieldCheckLine}>
          Alterar senha
        </SubmitButton>
      </div>
      <p className="form-error" role="alert">
        {state.error}
      </p>
      {pending ? <span className="sr-only" role="status">Alterando senha…</span> : null}
    </form>
  );
}
