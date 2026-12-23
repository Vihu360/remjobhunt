-- Ads are paid for once, for a set time, instead of by subscription.
ALTER TABLE "ads" ADD COLUMN "payment_id" TEXT, ADD COLUMN "live_until" TIMESTAMPTZ;
-- Ads already paid for stay up until the period they paid for ends.
UPDATE "ads" SET "payment_id" = "subscription_id",
  "live_until" = CASE WHEN "status" IN ('active', 'past_due') THEN "next_billing_at" END
WHERE "subscription_id" IS NOT NULL;
CREATE UNIQUE INDEX "ads_payment_id_key" ON "ads"("payment_id");
DROP INDEX "ads_subscription_id_key";
ALTER TABLE "ads" DROP COLUMN "subscription_id", DROP COLUMN "status", DROP COLUMN "next_billing_at";

-- Who was signed in when it was made, to list it under their account. Null: nobody.
ALTER TABLE "ads" ADD COLUMN "account_id" BIGINT REFERENCES "accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "ads_account_id_idx" ON "ads"("account_id");
