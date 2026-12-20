CREATE TABLE "auth_handoffs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"code_challenge" text NOT NULL,
	"identity_enc" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "auth_handoffs_code_uq" ON "auth_handoffs" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "auth_handoffs_expiry_idx" ON "auth_handoffs" USING btree ("expires_at");