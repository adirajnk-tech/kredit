CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"evidence_url" text,
	"reference" text,
	"note" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verifications_kind_ck" CHECK ("verifications"."kind" in ('selfie','id_seen','police','host_property')),
	CONSTRAINT "verifications_status_ck" CHECK ("verifications"."status" in ('pending','approved','rejected'))
);
--> statement-breakpoint
CREATE TABLE "vouches" (
	"id" uuid PRIMARY KEY NOT NULL,
	"voucher_id" uuid NOT NULL,
	"worker_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "karma_events" DROP CONSTRAINT "karma_events_source_ck";--> statement-breakpoint
ALTER TABLE "location_pings" DROP CONSTRAINT "location_pings_source_ck";--> statement-breakpoint
ALTER TABLE "task_messages" ADD COLUMN "warning" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "birth_year" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "adult_declared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_active_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "inactivity_warned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "emergency_contact_name" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "emergency_contact_enc" text;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifications" ADD CONSTRAINT "verifications_reviewed_by_staff_accounts_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."staff_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vouches" ADD CONSTRAINT "vouches_voucher_id_users_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vouches" ADD CONSTRAINT "vouches_worker_id_users_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verifications_user_idx" ON "verifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verifications_status_idx" ON "verifications" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "vouches_pair_uq" ON "vouches" USING btree ("voucher_id","worker_id");--> statement-breakpoint
CREATE INDEX "vouches_worker_idx" ON "vouches" USING btree ("worker_id");--> statement-breakpoint
ALTER TABLE "karma_events" ADD CONSTRAINT "karma_events_source_ck" CHECK ("karma_events"."source" in ('job','on_time','no_show','dispute','event','admin_adjustment','vouch'));--> statement-breakpoint
ALTER TABLE "location_pings" ADD CONSTRAINT "location_pings_source_ck" CHECK ("location_pings"."source" in ('availability','task_start','task_complete','event_check_in','manual','sos'));