-- Owners can edit their ads: this makes a changed image a new address, so browsers don't show the old one.
ALTER TABLE "ads" ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;
