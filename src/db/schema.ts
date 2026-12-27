import {
  boolean, check, date, foreignKey, index, integer, jsonb, pgEnum, pgTable,
  primaryKey, text, timestamp, uniqueIndex, uuid, varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const role = pgEnum("event_role", ["admin", "credentialing", "weighin", "judge", "photographer", "coordination"]);
export type EventRole = (typeof role.enumValues)[number];
export const registrationState = pgEnum("registration_state", ["draft", "confirmed", "awaiting_weighin", "withdrawn"]);
export const weighinState = pgEnum("weighin_state", ["pending", "fit", "rejected", "withdrawn"]);
export const categoryState = pgEnum("category_state", ["open", "review", "closed", "archived"]);

export const organizers = pgTable("organizers", {
  id: id(), name: text("name").notNull(), createdAt: createdAt(),
});

export const users = pgTable("users", {
  id: id(), organizerId: uuid("organizer_id").notNull().references(() => organizers.id),
  username: varchar("username", { length: 120 }).notNull(), displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(), active: boolean("active").notNull().default(true),
  isDeveloper: boolean("is_developer").notNull().default(false),
  mustChangePassword: boolean("must_change_password").notNull().default(true),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("users_username_uq").on(t.username)]);

export const events = pgTable("events", {
  id: id(), organizerId: uuid("organizer_id").notNull().references(() => organizers.id),
  name: text("name").notNull(), brand: varchar("brand", { length: 24 }).notNull(),
  startsOn: date("starts_on"), endsOn: date("ends_on"), venue: text("venue"),
  timezone: text("timezone").notNull().default("America/Fortaleza"),
  registrationOpensAt: timestamp("registration_opens_at", { withTimezone: true }),
  registrationClosesAt: timestamp("registration_closes_at", { withTimezone: true }),
  weighinOpensAt: timestamp("weighin_opens_at", { withTimezone: true }),
  weighinClosesAt: timestamp("weighin_closes_at", { withTimezone: true }),
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  reservedBibStart: integer("reserved_bib_start"), reservedBibEnd: integer("reserved_bib_end"),
  createdAt: createdAt(),
}, (t) => [index("events_organizer_status_idx").on(t.organizerId, t.status),
  check("events_bib_range_valid", sql`${t.reservedBibStart} IS NULL OR ${t.reservedBibEnd} >= ${t.reservedBibStart}`)]);

export const eventRoles = pgTable("event_roles", {
  userId: uuid("user_id").notNull().references(() => users.id),
  eventId: uuid("event_id").notNull().references(() => events.id),
  role: role("role").notNull(), active: boolean("active").notNull().default(true),
}, (t) => [primaryKey({ columns: [t.userId, t.eventId, t.role] }), index("event_roles_event_idx").on(t.eventId)]);

export const sessions = pgTable("sessions", {
  id: id(), userId: uuid("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }), createdAt: createdAt(),
});

export const athletes = pgTable("athletes", {
  id: id(), organizerId: uuid("organizer_id").notNull().references(() => organizers.id),
  fullName: text("full_name").notNull(), birthDate: date("birth_date"),
  documentEncrypted: text("document_encrypted"), contactEncrypted: text("contact_encrypted"),
  addressEncrypted: text("address_encrypted"), createdAt: createdAt(),
}, (t) => [index("athletes_organizer_name_idx").on(t.organizerId, t.fullName)]);

export const guardianConsents = pgTable("guardian_consents", {
  id: id(), athleteId: uuid("athlete_id").notNull().references(() => athletes.id),
  eventId: uuid("event_id").notNull().references(() => events.id),
  guardianName: text("guardian_name").notNull(), consentAt: timestamp("consent_at", { withTimezone: true }).notNull(),
  recordedBy: uuid("recorded_by").notNull().references(() => users.id),
  evidenceKey: text("evidence_key"),
}, (t) => [uniqueIndex("guardian_event_athlete_uq").on(t.eventId, t.athleteId)]);

export const categories = pgTable("categories", {
  id: id(), eventId: uuid("event_id").notNull().references(() => events.id),
  name: text("name").notNull(), division: text("division").notNull(),
  sortOrder: integer("sort_order").notNull().default(0), state: categoryState("state").notNull().default("open"),
  ruleVersion: integer("rule_version").notNull().default(1), createdAt: createdAt(),
}, (t) => [uniqueIndex("categories_event_name_uq").on(t.eventId, t.name), uniqueIndex("categories_id_event_uq").on(t.id, t.eventId)]);

export const registrations = pgTable("registrations", {
  id: id(), eventId: uuid("event_id").notNull().references(() => events.id),
  athleteId: uuid("athlete_id").notNull().references(() => athletes.id),
  trainerName: text("trainer_name"),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signedBy: uuid("signed_by").references(() => users.id),
  signedReference: text("signed_reference"),
  state: registrationState("state").notNull().default("draft"),
  weighinState: weighinState("weighin_state").notNull().default("pending"),
  bibNumber: integer("bib_number"), version: integer("version").notNull().default(1),
  createdAt: createdAt(),
}, (t) => [uniqueIndex("registration_event_athlete_uq").on(t.eventId, t.athleteId),
  uniqueIndex("registration_event_bib_uq").on(t.eventId, t.bibNumber),
  uniqueIndex("registration_id_event_uq").on(t.id, t.eventId),
  index("registrations_event_state_idx").on(t.eventId, t.state),
  check("bib_positive", sql`${t.bibNumber} IS NULL OR ${t.bibNumber} > 0`)]);

export const categoryEntries = pgTable("category_entries", {
  id: id(), eventId: uuid("event_id").notNull().references(() => events.id),
  registrationId: uuid("registration_id").notNull(), categoryId: uuid("category_id").notNull(),
  stageOrder: integer("stage_order"), createdAt: createdAt(),
}, (t) => [uniqueIndex("category_entry_uq").on(t.registrationId, t.categoryId),
  index("category_entries_order_idx").on(t.categoryId, t.stageOrder),
  foreignKey({ columns: [t.registrationId, t.eventId], foreignColumns: [registrations.id, registrations.eventId] }),
  foreignKey({ columns: [t.categoryId, t.eventId], foreignColumns: [categories.id, categories.eventId] })]);

export const cancellationRequests = pgTable("cancellation_requests", {
  id: id(), eventId: uuid("event_id").notNull().references(() => events.id),
  registrationId: uuid("registration_id").notNull().references(() => registrations.id),
  recordedBy: uuid("recorded_by").notNull().references(() => users.id),
  requestedAt: createdAt(), channel: varchar("channel", { length: 24 }).notNull(),
  reason: text("reason").notNull(), withinSevenDays: boolean("within_seven_days").notNull(),
  status: varchar("status", { length: 16 }).notNull().default("pending"),
  processedAt: timestamp("processed_at", { withTimezone: true }),
  processedBy: uuid("processed_by").references(() => users.id),
  resolution: text("resolution"),
}, (t) => [index("cancellation_event_status_idx").on(t.eventId, t.status),
  uniqueIndex("cancellation_one_pending_uq").on(t.registrationId).where(sql`${t.status} = 'pending'`),
  check("cancellation_status_valid", sql`${t.status} IN ('pending', 'processed')`)]);

export const weighins = pgTable("weighins", {
  id: id(), registrationId: uuid("registration_id").notNull().references(() => registrations.id),
  operatorId: uuid("operator_id").notNull().references(() => users.id),
  measuredAt: timestamp("measured_at", { withTimezone: true }).notNull().defaultNow(),
  measurements: jsonb("measurements").notNull(), decision: weighinState("decision").notNull(),
  reason: text("reason"), source: varchar("source", { length: 16 }).notNull().default("online"),
});

export const auditLog = pgTable("audit_log", {
  id: id(), eventId: uuid("event_id").references(() => events.id),
  actorId: uuid("actor_id").notNull().references(() => users.id),
  entityType: text("entity_type").notNull(), entityId: uuid("entity_id").notNull(),
  operation: text("operation").notNull(), before: jsonb("before_json"), after: jsonb("after_json"),
  reason: text("reason"), at: createdAt(),
}, (t) => [index("audit_event_at_idx").on(t.eventId, t.at)]);

export const sheetVersions = pgTable("sheet_versions", {
  id: id(), eventId: uuid("event_id").notNull().references(() => events.id),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  version: integer("version").notNull(),
  status: varchar("status", { length: 20 }).notNull(),
  generatedAt: createdAt(), generatedBy: uuid("generated_by").notNull().references(() => users.id),
  contentHash: text("content_hash").notNull(),
  snapshot: jsonb("snapshot").notNull(), storageKey: text("storage_key"),
}, (t) => [uniqueIndex("sheet_category_version_uq").on(t.categoryId, t.version)]);

export const judgeScores = pgTable("judge_scores", {
  id: id(), eventId: uuid("event_id").notNull().references(() => events.id),
  categoryId: uuid("category_id").notNull().references(() => categories.id),
  entryId: uuid("entry_id").notNull().references(() => categoryEntries.id),
  judgeUserId: uuid("judge_user_id").notNull().references(() => users.id),
  score: varchar("score", { length: 24 }), state: varchar("state", { length: 16 }).notNull().default("draft"),
  version: integer("version").notNull().default(1),
  submittedAt: timestamp("submitted_at", { withTimezone: true }), updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("score_entry_judge_uq").on(t.entryId, t.judgeUserId),
  index("scores_category_state_idx").on(t.categoryId, t.state)]);
