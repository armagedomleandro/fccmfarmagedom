"use server";

import { and, eq, sql } from "drizzle-orm";
import { hash, verify } from "@node-rs/argon2";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { database } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { requireUser } from "@/lib/access";

export type LoginState = { error: string };
const genericError = "Não foi possível entrar. Confira seus dados ou procure o administrador.";

export async function login(_: LoginState, form: FormData): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const pepper = process.env.AUTH_PEPPER;
  if (!pepper || username.length > 120 || password.length > 256 || !username || !password) return { error: genericError };
  const db = database();
  const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  if (!user || !user.active || (user.lockedUntil && user.lockedUntil > new Date())) {
    return { error: genericError };
  }
  if (user.lockedUntil) {
    await db.update(users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
  }
  const valid = await verify(user.passwordHash, password + pepper);
  if (!valid) {
    const [failed] = await db.update(users).set({ failedAttempts: user.lockedUntil ? 1 : sql`${users.failedAttempts} + 1` })
      .where(and(eq(users.id, user.id), eq(users.active, true))).returning({ failedAttempts: users.failedAttempts });
    if (failed && failed.failedAttempts >= 5) {
      await db.update(users).set({ failedAttempts: 0, lockedUntil: new Date(Date.now() + 15 * 60_000) }).where(eq(users.id, user.id));
    }
    return { error: genericError };
  }
  await db.update(users).set({ failedAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await db.insert(sessions).values({ userId: user.id, tokenHash, expiresAt: new Date(Date.now() + 12 * 60 * 60_000) });
  (await cookies()).set("champ_session", token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/", maxAge: 12 * 60 * 60,
  });
  redirect(user.mustChangePassword ? "/conta" : "/eventos");
}

export type PasswordState = { error: string };

export async function changePassword(_: PasswordState, form: FormData): Promise<PasswordState> {
  const user = await requireUser({ allowPasswordChange: true });
  const current = String(form.get("currentPassword") ?? "");
  const next = String(form.get("newPassword") ?? "");
  const confirm = String(form.get("confirmPassword") ?? "");
  if (!current || next.length < 15 || next.length > 256 || next !== confirm || next === current) {
    return { error: "Confira a senha atual e a nova senha (15 a 256 caracteres)." };
  }
  const pepper = process.env.AUTH_PEPPER;
  if (!pepper || pepper.length < 32) throw new Error("AUTH_PEPPER não configurado.");
  const db = database();
  const [account] = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  if (!account || !(await verify(account.passwordHash, current + pepper))) {
    return { error: "Senha atual incorreta." };
  }
  const passwordHash = await hash(next + pepper);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash, mustChangePassword: false,
      failedAttempts: 0, lockedUntil: null }).where(eq(users.id, user.id));
    await tx.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, user.id));
  });
  (await cookies()).delete("champ_session");
  redirect("/entrar?senha=alterada");
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get("champ_session")?.value;
  if (token) {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await database().update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.tokenHash, tokenHash));
  }
  jar.delete("champ_session");
  redirect("/entrar");
}
