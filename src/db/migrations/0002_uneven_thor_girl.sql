CREATE TABLE "cancellation_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"registration_id" uuid NOT NULL,
	"recorded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"channel" varchar(24) NOT NULL,
	"reason" text NOT NULL,
	"within_seven_days" boolean NOT NULL,
	"status" varchar(16) DEFAULT 'pending' NOT NULL,
	"processed_at" timestamp with time zone,
	"processed_by" uuid,
	"resolution" text,
	CONSTRAINT "cancellation_status_valid" CHECK ("cancellation_requests"."status" IN ('pending', 'processed'))
);
--> statement-breakpoint
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_registration_id_registrations_id_fk" FOREIGN KEY ("registration_id") REFERENCES "public"."registrations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cancellation_requests" ADD CONSTRAINT "cancellation_requests_processed_by_users_id_fk" FOREIGN KEY ("processed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cancellation_event_status_idx" ON "cancellation_requests" USING btree ("event_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "cancellation_one_pending_uq" ON "cancellation_requests" USING btree ("registration_id") WHERE "cancellation_requests"."status" = 'pending';