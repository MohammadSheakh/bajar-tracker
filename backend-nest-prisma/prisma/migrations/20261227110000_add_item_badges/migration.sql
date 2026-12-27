-- CreateEnum
CREATE TYPE "BadgeTone" AS ENUM ('NEUTRAL', 'EMERALD', 'AMBER', 'ROSE');

-- CreateTable
CREATE TABLE "ItemBadge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "tone" "BadgeTone" NOT NULL DEFAULT 'NEUTRAL',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ItemBadge_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN "badgeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ItemBadge_userId_slug_key" ON "ItemBadge"("userId", "slug");
CREATE INDEX "ItemBadge_userId_sortOrder_idx" ON "ItemBadge"("userId", "sortOrder");
CREATE INDEX "Ingredient_badgeId_idx" ON "Ingredient"("badgeId");

-- AddForeignKey
ALTER TABLE "ItemBadge" ADD CONSTRAINT "ItemBadge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_badgeId_fkey" FOREIGN KEY ("badgeId") REFERENCES "ItemBadge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed default badges for existing users and backfill existing ingredients to 'Need'
INSERT INTO "ItemBadge" ("id", "userId", "name", "slug", "tone", "sortOrder", "createdAt", "updatedAt")
SELECT 'badge_need_' || "id", "id", 'Need', 'need', 'NEUTRAL', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

INSERT INTO "ItemBadge" ("id", "userId", "name", "slug", "tone", "sortOrder", "createdAt", "updatedAt")
SELECT 'badge_urgent_' || "id", "id", 'Urgent', 'urgent', 'ROSE', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

INSERT INTO "ItemBadge" ("id", "userId", "name", "slug", "tone", "sortOrder", "createdAt", "updatedAt")
SELECT 'badge_optional_' || "id", "id", 'Optional', 'optional', 'AMBER', 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

INSERT INTO "ItemBadge" ("id", "userId", "name", "slug", "tone", "sortOrder", "createdAt", "updatedAt")
SELECT 'badge_bought_' || "id", "id", 'Bought', 'bought', 'EMERALD', 3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

UPDATE "Ingredient"
SET "badgeId" = 'badge_need_' || "userId"
WHERE "userId" IS NOT NULL AND "badgeId" IS NULL;

