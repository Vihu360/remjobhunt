-- Brand ads on the jobs page, each live while its subscription is paid.
CREATE TABLE "ads" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "token" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "link" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "image" BYTEA NOT NULL,
    "image_type" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "dodo_customer_id" TEXT,
    "subscription_id" TEXT,
    "status" TEXT,
    "next_billing_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ads_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ads_link_https" CHECK ("link" LIKE 'https://%')
);
CREATE UNIQUE INDEX "ads_token_key" ON "ads"("token");
CREATE UNIQUE INDEX "ads_subscription_id_key" ON "ads"("subscription_id");
CREATE INDEX "ads_dodo_customer_id_idx" ON "ads"("dodo_customer_id");

-- The advertiser email list this replaces, which nobody is on.
ALTER TYPE "SubscriberKind" RENAME TO "SubscriberKind_old";
CREATE TYPE "SubscriberKind" AS ENUM ('candidate', 'employer');
ALTER TABLE "subscribers" ALTER COLUMN "kind" TYPE "SubscriberKind" USING ("kind"::text::"SubscriberKind");
DROP TYPE "SubscriberKind_old";
