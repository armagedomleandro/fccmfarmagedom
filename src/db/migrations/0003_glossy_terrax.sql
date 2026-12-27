ALTER TABLE "registrations" ADD COLUMN "signed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "signed_by" uuid;--> statement-breakpoint
ALTER TABLE "registrations" ADD COLUMN "signed_reference" text;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_signed_by_users_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;