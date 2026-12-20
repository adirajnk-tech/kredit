CREATE TABLE "place_reviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"place_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"perspective" text NOT NULL,
	"stars" integer NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"comment" text,
	"verified_visit" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_reviews_perspective_ck" CHECK ("place_reviews"."perspective" in ('guest','worker')),
	CONSTRAINT "place_reviews_stars_ck" CHECK ("place_reviews"."stars" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "places" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"area" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"added_by" uuid,
	"status" text DEFAULT 'active' NOT NULL,
	"hidden_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "places_kind_ck" CHECK ("places"."kind" in ('hotel','homestay','villa','restaurant','shop','other')),
	CONSTRAINT "places_status_ck" CHECK ("places"."status" in ('active','hidden'))
);
--> statement-breakpoint
CREATE TABLE "ride_bookings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"ride_id" uuid NOT NULL,
	"rider_id" uuid NOT NULL,
	"settle" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"share_paise" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ride_bookings_settle_ck" CHECK ("ride_bookings"."settle" in ('upi','karma')),
	CONSTRAINT "ride_bookings_status_ck" CHECK ("ride_bookings"."status" in ('requested','accepted','declined','cancelled','completed'))
);
--> statement-breakpoint
CREATE TABLE "rides" (
	"id" uuid PRIMARY KEY NOT NULL,
	"driver_id" uuid NOT NULL,
	"vehicle" text NOT NULL,
	"from_lat" double precision NOT NULL,
	"from_lng" double precision NOT NULL,
	"from_label" text NOT NULL,
	"to_lat" double precision NOT NULL,
	"to_lng" double precision NOT NULL,
	"to_label" text NOT NULL,
	"depart_at" timestamp with time zone NOT NULL,
	"seats" integer NOT NULL,
	"seats_taken" integer DEFAULT 0 NOT NULL,
	"distance_km" real NOT NULL,
	"mileage_kmpl" real NOT NULL,
	"fuel_price_paise" integer NOT NULL,
	"fuel_cost_paise" integer NOT NULL,
	"note" text,
	"status" text DEFAULT 'open' NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rides_vehicle_ck" CHECK ("rides"."vehicle" in ('car','bike','scooter')),
	CONSTRAINT "rides_status_ck" CHECK ("rides"."status" in ('open','completed','cancelled')),
	CONSTRAINT "rides_seats_ck" CHECK ("rides"."seats" between 1 and 4 and "rides"."seats_taken" between 0 and "rides"."seats")
);
--> statement-breakpoint
CREATE TABLE "skill_listings" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"exchange" text NOT NULL,
	"rate_paise" integer,
	"area" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"remote" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skill_listings_exchange_ck" CHECK ("skill_listings"."exchange" in ('money','karma','either')),
	CONSTRAINT "skill_listings_status_ck" CHECK ("skill_listings"."status" in ('active','paused','hidden'))
);
--> statement-breakpoint
CREATE TABLE "skill_sessions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"listing_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	"exchange" text NOT NULL,
	"message" text NOT NULL,
	"status" text DEFAULT 'requested' NOT NULL,
	"stars" integer,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skill_sessions_exchange_ck" CHECK ("skill_sessions"."exchange" in ('money','karma')),
	CONSTRAINT "skill_sessions_status_ck" CHECK ("skill_sessions"."status" in ('requested','accepted','declined','cancelled','completed')),
	CONSTRAINT "skill_sessions_stars_ck" CHECK ("skill_sessions"."stars" is null or "skill_sessions"."stars" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "karma_events" DROP CONSTRAINT "karma_events_source_ck";--> statement-breakpoint
ALTER TABLE "place_reviews" ADD CONSTRAINT "place_reviews_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_reviews" ADD CONSTRAINT "place_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_hidden_by_staff_accounts_id_fk" FOREIGN KEY ("hidden_by") REFERENCES "public"."staff_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_bookings" ADD CONSTRAINT "ride_bookings_ride_id_rides_id_fk" FOREIGN KEY ("ride_id") REFERENCES "public"."rides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_bookings" ADD CONSTRAINT "ride_bookings_rider_id_users_id_fk" FOREIGN KEY ("rider_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rides" ADD CONSTRAINT "rides_driver_id_users_id_fk" FOREIGN KEY ("driver_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_listings" ADD CONSTRAINT "skill_listings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_sessions" ADD CONSTRAINT "skill_sessions_listing_id_skill_listings_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."skill_listings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_sessions" ADD CONSTRAINT "skill_sessions_provider_id_users_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_sessions" ADD CONSTRAINT "skill_sessions_learner_id_users_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "place_reviews_uq" ON "place_reviews" USING btree ("place_id","user_id","perspective");--> statement-breakpoint
CREATE INDEX "place_reviews_place_idx" ON "place_reviews" USING btree ("place_id","created_at");--> statement-breakpoint
CREATE INDEX "places_geo_idx" ON "places" USING btree ("status","lat","lng");--> statement-breakpoint
CREATE UNIQUE INDEX "ride_bookings_uq" ON "ride_bookings" USING btree ("ride_id","rider_id");--> statement-breakpoint
CREATE INDEX "ride_bookings_rider_idx" ON "ride_bookings" USING btree ("rider_id");--> statement-breakpoint
CREATE INDEX "rides_depart_idx" ON "rides" USING btree ("status","depart_at");--> statement-breakpoint
CREATE INDEX "rides_driver_idx" ON "rides" USING btree ("driver_id","depart_at");--> statement-breakpoint
CREATE INDEX "skill_listings_geo_idx" ON "skill_listings" USING btree ("status","lat","lng");--> statement-breakpoint
CREATE INDEX "skill_listings_user_idx" ON "skill_listings" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "skill_sessions_provider_idx" ON "skill_sessions" USING btree ("provider_id","status");--> statement-breakpoint
CREATE INDEX "skill_sessions_learner_idx" ON "skill_sessions" USING btree ("learner_id","status");--> statement-breakpoint
ALTER TABLE "karma_events" ADD CONSTRAINT "karma_events_source_ck" CHECK ("karma_events"."source" in ('job','on_time','no_show','dispute','event','admin_adjustment','vouch','ride','skill'));