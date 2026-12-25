"use server";

import { hash, Algorithm } from "@node-rs/argon2";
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
  const passwordHash = await hash(input.password + pepper, { algorithm: Algorithm.Argon2id });
  await database().transaction(async (tx) => {
    const [newUser] = await tx.insert(users).values({ organizerId: event.organizerId,
      username: input.username, displayName: input.displayName, passwordHash }).returning({ id: users.id });
    await tx.insert(eventRoles).values({ eventId, userId: newUser.id, role: input.role });
    await tx.insert(auditLog).values({ eventId, actorId: user.id, entityType: "user", entityId: newUser.id,
      operation: "create", after: { username: input.username, role: input.role } });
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
