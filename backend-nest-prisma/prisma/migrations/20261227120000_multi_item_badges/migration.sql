-- Track one-time starter badge seeding so deleted starter badges do not re-appear
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "badgesSeeded" BOOLEAN NOT NULL DEFAULT false;
UPDATE "User" SET "badgesSeeded" = true;

-- Create many-to-many join table allowing zero, one, or multiple badges per ingredient
CREATE TABLE "IngredientBadge" (
    "ingredientId" TEXT NOT NULL,
    "badgeId" TEXT NOT NULL,

    CONSTRAINT "IngredientBadge_pkey" PRIMARY KEY ("ingredientId","badgeId")
);

CREATE INDEX "IngredientBadge_badgeId_idx" ON "IngredientBadge"("badgeId");

ALTER TABLE "IngredientBadge" ADD CONSTRAINT "IngredientBadge_ingredientId_fkey"
    FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "IngredientBadge" ADD CONSTRAINT "IngredientBadge_badgeId_fkey"
    FOREIGN KEY ("badgeId") REFERENCES "ItemBadge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Preserve existing single-badge assignments
INSERT INTO "IngredientBadge" ("ingredientId", "badgeId")
SELECT "id", "badgeId"
FROM "Ingredient"
WHERE "badgeId" IS NOT NULL
ON CONFLICT DO NOTHING;

-- Remove legacy single-badge column
ALTER TABLE "Ingredient" DROP CONSTRAINT IF EXISTS "Ingredient_badgeId_fkey";
DROP INDEX IF EXISTS "Ingredient_badgeId_idx";
ALTER TABLE "Ingredient" DROP COLUMN IF EXISTS "badgeId";

