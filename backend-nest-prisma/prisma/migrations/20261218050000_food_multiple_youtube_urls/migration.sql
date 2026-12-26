-- AlterTable
ALTER TABLE "Food" ADD COLUMN "youtubeUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- Migrate existing single youtubeUrl values
UPDATE "Food"
SET "youtubeUrls" = ARRAY["youtubeUrl"]
WHERE "youtubeUrl" IS NOT NULL AND "youtubeUrl" <> '';

-- Drop old column
ALTER TABLE "Food" DROP COLUMN "youtubeUrl";

