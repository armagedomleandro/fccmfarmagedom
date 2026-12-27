"use client";

import { useActionState, useEffect, useState } from "react";
import { animate } from "animejs";
import { RiArrowRightLine, RiEyeLine, RiEyeOffLine, RiLock2Line, RiUser3Line } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Field } from "@/components/ui/form";
import { useAnimeScope, prefersReducedMotion } from "@/components/motion/use-anime-scope";
import { login, type LoginState } from "@/modules/auth/actions";

const initial: LoginState = { error: "" };

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);
  const [visible, setVisible] = useState(false);
  const { rootRef, scopeRef } = useAnimeScope<HTMLFormElement>((scope) => {
    scope.add("submit", () => {
      if (prefersReducedMotion()) return;
      const button = rootRef.current?.querySelector(".login-submit");
      if (button) animate(button, { scale: [1, 0.985, 1], duration: 260, ease: "outQuad" });
    });
    scope.add("error", () => {
      if (prefersReducedMotion()) return;
      const message = rootRef.current?.querySelector(".form-error");
      if (message) animate(message, { translateX: [0, -5, 5, -3, 0], duration: 290, ease: "outQuad" });
    });
  });

  useEffect(() => {
    if (pending) scopeRef.current?.methods.submit();
  }, [pending, scopeRef]);
  useEffect(() => {
    if (state.error) scopeRef.current?.methods.error();
  }, [state.error, scopeRef]);

  return <form ref={rootRef} action={action} className="login-form">
    <Field className="login-field" label="Usuário ou e-mail" name="username" type="email" autoComplete="username" required
      leadingIcon={RiUser3Line} fieldClassName="login-input-wrap" placeholder="Digite seu usuário ou e-mail" />
    <Field className="login-field" label="Senha" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required
      leadingIcon={RiLock2Line} fieldClassName="login-input-wrap" placeholder="Digite sua senha"
      trailingAddon={<Button variant="ghost" iconOnly leadingIcon={visible ? RiEyeOffLine : RiEyeLine}
        className="password-visibility" aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={visible} onClick={() => setVisible(!visible)} />} />
    <Button className="login-submit" type="submit" disabled={pending} trailingIcon={RiArrowRightLine}
      aria-busy={pending || undefined}>{pending ? "Entrando..." : "Entrar no sistema"}</Button>
    <p className="form-error" role={state.error ? "alert" : undefined}>{state.error}</p>
  </form>;
}
