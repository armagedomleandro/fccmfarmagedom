"use server";

import { hash } from "@node-rs/argon2";
import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { database } from "@/db/client";
import { auditLog, eventRoles, sessions, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";

const allowedRoles = ["admin", "credentialing", "weighin", "judge", "photographer", "coordination"] as const;

export async function createTeamUser(eventId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  const input = z.object({ username: z.email().max(120).transform((s) => s.toLowerCase()),
    displayName: z.string().trim().min(3).max(120), password: z.string().min(6).max(256),
    role: z.enum(allowedRoles) }).parse({ username: form.get("username"), displayName: form.get("displayName"),
    password: form.get("password"), role: form.get("role") });
  const pepper = process.env.AUTH_PEPPER;
  if (!pepper || pepper.length < 32) throw new Error("AUTH_PEPPER não configurado.");
  const passwordHash = await hash(input.password + pepper);
  await database().transaction(async (tx) => {
    const [newUser] = await tx.insert(users).values({ organizerId: event.organizerId,
      username: input.username, displayName: input.displayName, passwordHash,
      mustChangePassword: true }).returning({ id: users.id });
    await tx.insert(eventRoles).values({ eventId, userId: newUser.id, role: input.role });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "user", entityId: newUser.id,
      operation: "create", after: { username: input.username, role: input.role } });
  });
  revalidatePath(`/eventos/${eventId}/config`);
}

export async function grantEventRole(eventId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  const input = z.object({ userId: z.uuid(), role: z.enum(allowedRoles) }).parse({
    userId: form.get("userId"), role: form.get("role"),
  });
  await database().transaction(async (tx) => {
    const [target] = await tx.select({ id: users.id }).from(users).where(and(
      eq(users.id, input.userId), eq(users.organizerId, event.organizerId), eq(users.active, true),
    )).limit(1);
    if (!target) throw new Error("Usuário indisponível nesta organização.");
    const [existing] = await tx.select({ active: eventRoles.active }).from(eventRoles).where(and(
      eq(eventRoles.eventId, eventId), eq(eventRoles.userId, target.id), eq(eventRoles.role, input.role),
    )).limit(1);
    if (existing?.active) return;
    await tx.insert(eventRoles).values({ eventId, userId: target.id, role: input.role }).onConflictDoUpdate({
      target: [eventRoles.userId, eventRoles.eventId, eventRoles.role], set: { active: true },
    });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "event_role", entityId: target.id,
      operation: "grant", before: existing ? { role: input.role, active: false } : null,
      after: { role: input.role, active: true } });
  });
  revalidatePath(`/eventos/${eventId}/config`);
}

export async function revokeEventRole(eventId: string, userId: string, role: typeof allowedRoles[number]) {
  const { user, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  if (userId === user.id) throw new Error("Você não pode remover seu próprio acesso.");
  await database().transaction(async (tx) => {
    const [changed] = await tx.update(eventRoles).set({ active: false })
      .where(and(eq(eventRoles.eventId, eventId), eq(eventRoles.userId, userId), eq(eventRoles.role, role), eq(eventRoles.active, true)))
      .returning({ userId: eventRoles.userId });
    if (changed) await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "event_role", entityId: userId,
      operation: "revoke", before: { role, active: true }, after: { role, active: false } });
  });
  revalidatePath(`/eventos/${eventId}/config`);
}

export async function setTeamUserActive(eventId: string, targetId: string, active: boolean) {
  const { user, event, roles } = await requireEvent(eventId, ["admin"]);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  if (targetId === user.id) throw new Error("Você não pode desativar sua própria conta.");
  await database().transaction(async (tx) => {
    const [target] = await tx.select({ id: users.id, active: users.active, username: users.username,
      isDeveloper: users.isDeveloper }).from(users)
      .innerJoin(eventRoles, eq(eventRoles.userId, users.id))
      .where(and(eq(users.id, targetId), eq(users.organizerId, event.organizerId),
        eq(eventRoles.eventId, eventId))).limit(1);
    if (!target || target.isDeveloper) throw new Error("Conta da equipe indisponível.");
    if (target.active === active) return;
    await tx.update(users).set({ active }).where(eq(users.id, target.id));
    if (!active) await tx.update(sessions).set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, target.id), isNull(sessions.revokedAt)));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "user", entityId: target.id,
      operation: active ? "reactivate" : "deactivate", before: { active: target.active },
      after: { active, username: target.username } });
  });
  revalidatePath(`/eventos/${eventId}/config`);
}

export async function resetTeamPassword(eventId: string, targetId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId, ["admin"]);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  if (targetId === user.id) throw new Error("Altere sua própria senha em Minha conta.");
  const password = z.string().min(6).max(256).parse(form.get("password"));
  const reason = z.string().trim().min(10).max(500).parse(form.get("reason"));
  const pepper = process.env.AUTH_PEPPER;
  if (!pepper || pepper.length < 32) throw new Error("AUTH_PEPPER não configurado.");
  const passwordHash = await hash(password + pepper);
  await database().transaction(async (tx) => {
    const [target] = await tx.select({ id: users.id, username: users.username, isDeveloper: users.isDeveloper })
      .from(users).innerJoin(eventRoles, eq(eventRoles.userId, users.id))
      .where(and(eq(users.id, targetId), eq(users.organizerId, event.organizerId),
        eq(eventRoles.eventId, eventId), eq(eventRoles.active, true), eq(users.active, true))).limit(1);
    if (!target || target.isDeveloper) throw new Error("Usuário da equipe não disponível para redefinição.");
    await tx.update(users).set({ passwordHash, mustChangePassword: true, failedAttempts: 0, lockedUntil: null })
      .where(eq(users.id, target.id));
    await tx.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, target.id), isNull(sessions.revokedAt)));
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "user", entityId: target.id,
      operation: "reset_password", after: { username: target.username, mustChangePassword: true }, reason });
  });
  revalidatePath(`/eventos/${eventId}/config`);
}
