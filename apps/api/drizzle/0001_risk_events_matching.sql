CREATE TABLE "event_attendance" (
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"checked_in_at" timestamp with time zone,
	"check_in_distance_m" real,
	"checked_out_at" timestamp with time zone,
	"confirmed" boolean,
	CONSTRAINT "event_attendance_event_id_user_id_pk" PRIMARY KEY("event_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"leader_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"address_text" text,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"capacity" integer NOT NULL,
	"karma_per_person" integer NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_status_ck" CHECK ("events"."status" in ('scheduled','completed','cancelled')),
	CONSTRAINT "events_capacity_ck" CHECK ("events"."capacity" between 1 and 500),
	CONSTRAINT "events_karma_ck" CHECK ("events"."karma_per_person" between 1 and 20)
);
--> statement-breakpoint
CREATE TABLE "location_pings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"accuracy_m" real,
	"mocked" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "location_pings_source_ck" CHECK ("location_pings"."source" in ('availability','task_start','task_complete','event_check_in','manual'))
);
--> statement-breakpoint
ALTER TABLE "karma_events" DROP CONSTRAINT "karma_events_source_ck";--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "photo_urls" text[] DEFAULT ARRAY[]::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "complete_distance_m" real;--> statement-breakpoint
ALTER TABLE "flags" ADD COLUMN "severity" text DEFAULT 'medium' NOT NULL;--> statement-breakpoint
ALTER TABLE "flags" ADD COLUMN "source_id" text;--> statement-breakpoint
ALTER TABLE "event_attendance" ADD CONSTRAINT "event_attendance_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_attendance" ADD CONSTRAINT "event_attendance_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_leader_id_users_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "location_pings" ADD CONSTRAINT "location_pings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_attendance_user_idx" ON "event_attendance" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "events_time_idx" ON "events" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "events_geo_idx" ON "events" USING btree ("lat","lng");--> statement-breakpoint
CREATE INDEX "location_pings_user_time_idx" ON "location_pings" USING btree ("user_id","recorded_at");--> statement-breakpoint
CREATE INDEX "flags_user_rule_source_idx" ON "flags" USING btree ("user_id","rule","source_id");--> statement-breakpoint
ALTER TABLE "karma_events" ADD CONSTRAINT "karma_events_source_ck" CHECK ("karma_events"."source" in ('job','on_time','no_show','dispute','event','admin_adjustment'));--> statement-breakpoint
ALTER TABLE "flags" ADD CONSTRAINT "flags_severity_ck" CHECK ("flags"."severity" in ('low','medium','high'));