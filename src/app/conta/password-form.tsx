"use client";

import { useActionState } from "react";
import { changePassword, type PasswordState } from "@/modules/auth/actions";

const initial: PasswordState = { error: "" };

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, initial);
  return <form action={action} className="stack-form">
    <label>Senha atual<input name="currentPassword" type="password" autoComplete="current-password" required /></label>
    <label>Nova senha (mínimo 15 caracteres)<input name="newPassword" type="password" autoComplete="new-password" minLength={15} maxLength={256} required /></label>
    <label>Confirme a nova senha<input name="confirmPassword" type="password" autoComplete="new-password" minLength={15} maxLength={256} required /></label>
    <button className="primary-button" type="submit" disabled={pending}>{pending ? "Alterando..." : "Alterar senha"}</button>
    <p className="form-error" role="alert">{state.error}</p>
  </form>;
}
