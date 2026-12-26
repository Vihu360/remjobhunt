-- Accounts from before email codes have no date: they enter a code the next time they sign in.
ALTER TABLE "accounts" ADD COLUMN "email_verified_at" TIMESTAMPTZ;

-- CreateTable
CREATE TABLE "email_codes" (
    "id" BIGSERIAL NOT NULL,
    "ticket_hash" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT,
    "code_hash" TEXT NOT NULL,
    "visitor" TEXT NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_codes_ticket_hash_idx" ON "email_codes"("ticket_hash");

-- CreateIndex
CREATE INDEX "email_codes_created_at_idx" ON "email_codes"("created_at");
