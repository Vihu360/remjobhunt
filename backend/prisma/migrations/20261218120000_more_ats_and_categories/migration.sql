-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Ats" ADD VALUE 'workday';
ALTER TYPE "Ats" ADD VALUE 'workable';
ALTER TYPE "Ats" ADD VALUE 'smartrecruiters';
ALTER TYPE "Ats" ADD VALUE 'personio';
ALTER TYPE "Ats" ADD VALUE 'recruitee';
ALTER TYPE "Ats" ADD VALUE 'breezy';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Category" ADD VALUE 'finance';
ALTER TYPE "Category" ADD VALUE 'people';
ALTER TYPE "Category" ADD VALUE 'healthcare';
ALTER TYPE "Category" ADD VALUE 'education';
ALTER TYPE "Category" ADD VALUE 'hospitality';
ALTER TYPE "Category" ADD VALUE 'retail';
ALTER TYPE "Category" ADD VALUE 'logistics';
ALTER TYPE "Category" ADD VALUE 'hardware';
ALTER TYPE "Category" ADD VALUE 'science';
ALTER TYPE "Category" ADD VALUE 'manufacturing';
ALTER TYPE "Category" ADD VALUE 'trades';
ALTER TYPE "Category" ADD VALUE 'security';
ALTER TYPE "Category" ADD VALUE 'realestate';

