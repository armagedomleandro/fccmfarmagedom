"use server";

import { hash } from "@node-rs/argon2";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { database } from "@/db/client";
import { auditLog, eventRoles, users } from "@/db/schema";
import { requireEvent } from "@/lib/access";

const allowedRoles = ["admin", "credentialing", "weighin", "judge", "photographer", "coordination"] as const;

export async function createTeamUser(eventId: string, form: FormData) {
  const { user, event, roles } = await requireEvent(eventId);
  if (!user.isDeveloper && !roles.includes("admin")) throw new Error("Acesso não permitido.");
  const input = z.object({ username: z.email().max(120).transform((s) => s.toLowerCase()),
    displayName: z.string().trim().min(3).max(120), password: z.string().min(15).max(256),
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
