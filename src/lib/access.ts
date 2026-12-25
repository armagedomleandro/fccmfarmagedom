import { and, eq, gt, isNull } from "drizzle-orm";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { database } from "@/db/client";
import { eventRoles, events, sessions, users, type EventRole } from "@/db/schema";

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function currentUser() {
  const jar = await cookies();
  const token = jar.get("champ_session")?.value;
  if (!token) return null;
  const db = database();
  const [row] = await db.select({ user: users, session: sessions }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hash(token)), eq(users.active, true),
      isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date())))
    .limit(1);
  if (!row || Date.now() - row.session.lastUsedAt.getTime() > 30 * 60_000) return null;
  await db.update(sessions).set({ lastUsedAt: new Date() }).where(eq(sessions.id, row.session.id));
  return { id: row.user.id, organizerId: row.user.organizerId,
    displayName: row.user.displayName, isDeveloper: row.user.isDeveloper,
    mustChangePassword: row.user.mustChangePassword };
}

export async function requireUser({ allowPasswordChange = false }: { allowPasswordChange?: boolean } = {}) {
  const user = await currentUser();
  if (!user) redirect("/entrar");
  if (user.mustChangePassword && !allowPasswordChange) redirect("/conta");
  return user;
}

export async function requireEvent(eventId: string, roles?: EventRole[]) {
  const user = await requireUser();
  const db = database();
  if (user.isDeveloper) {
    const [event] = await db.select().from(events).where(eq(events.id, eventId)).limit(1);
    if (!event) redirect("/eventos");
    return { user, event, roles: ["admin" as const] };
  }
  const permitted = await db.select({ event: events, role: eventRoles.role }).from(eventRoles)
    .innerJoin(events, eq(events.id, eventRoles.eventId))
    .where(and(eq(eventRoles.userId, user.id), eq(eventRoles.eventId, eventId),
      eq(eventRoles.active, true), eq(events.organizerId, user.organizerId)));
  const allowed = roles ? permitted.filter((item) => roles.includes(item.role)) : permitted;
  if (!allowed.length) redirect("/eventos");
  return { user, event: allowed[0].event, roles: permitted.map((item) => item.role) };
}
