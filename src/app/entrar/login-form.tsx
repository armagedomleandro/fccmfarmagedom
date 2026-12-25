"use client";

import { useActionState, useState } from "react";
import { login, type LoginState } from "@/modules/auth/actions";

const initial: LoginState = { error: "" };

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);
  const [visible, setVisible] = useState(false);
  return <form action={action} className="login-form">
    <label htmlFor="username">Usuário ou e-mail</label>
    <div className="login-input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2Z" /></svg>
      <input id="username" name="username" type="email" autoComplete="username" required placeholder="Digite seu usuário ou e-mail" /></div>
    <label htmlFor="password">Senha</label>
    <div className="login-input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V7a5 5 0 0 1 10 0v3" /></svg>
      <input id="password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" minLength={15} required placeholder="Digite sua senha" />
      <button className="password-visibility" type="button" aria-label={visible ? "Ocultar senha" : "Mostrar senha"} aria-pressed={visible} onClick={() => setVisible(!visible)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="3" />{visible && <path d="M3 3 21 21" />}</svg></button></div>
    <button className="login-submit" type="submit" disabled={pending}><span>{pending ? "Entrando..." : "Entrar no sistema"}</span><span aria-hidden="true">→</span></button>
    <p className="form-error" role="alert">{state.error}</p>
  </form>;
}
