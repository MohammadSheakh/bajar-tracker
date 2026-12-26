-- CreateTable
CREATE TABLE "BajarList" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sourceListId" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BajarList_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "BajarTaxonomy" ADD COLUMN "listId" TEXT;
ALTER TABLE "Food" ADD COLUMN "listId" TEXT;
ALTER TABLE "Ingredient" ADD COLUMN "listId" TEXT;

-- Seed a default General List for every existing user and backfill existing records
INSERT INTO "BajarList" ("id", "userId", "name", "isDefault", "isPublic", "createdAt", "updatedAt")
SELECT 'list_' || "id", "id", 'General List', true, false, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "User";

UPDATE "BajarTaxonomy" SET "listId" = 'list_' || "userId" WHERE "userId" IS NOT NULL;
UPDATE "Food" SET "listId" = 'list_' || "userId" WHERE "userId" IS NOT NULL;
UPDATE "Ingredient" SET "listId" = 'list_' || "userId" WHERE "userId" IS NOT NULL;

-- DropIndex
DROP INDEX "BajarTaxonomy_userId_type_slug_key";

-- CreateIndex
CREATE INDEX "BajarList_userId_idx" ON "BajarList"("userId");
CREATE INDEX "BajarList_userId_sourceListId_idx" ON "BajarList"("userId", "sourceListId");
CREATE INDEX "BajarList_isPublic_idx" ON "BajarList"("isPublic");
CREATE INDEX "BajarTaxonomy_listId_type_sortOrder_idx" ON "BajarTaxonomy"("listId", "type", "sortOrder");
CREATE UNIQUE INDEX "BajarTaxonomy_listId_type_slug_key" ON "BajarTaxonomy"("listId", "type", "slug");
CREATE INDEX "Food_listId_idx" ON "Food"("listId");
CREATE INDEX "Ingredient_listId_idx" ON "Ingredient"("listId");

-- AddForeignKey
ALTER TABLE "BajarList" ADD CONSTRAINT "BajarList_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BajarList" ADD CONSTRAINT "BajarList_sourceListId_fkey" FOREIGN KEY ("sourceListId") REFERENCES "BajarList"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "BajarTaxonomy" ADD CONSTRAINT "BajarTaxonomy_listId_fkey" FOREIGN KEY ("listId") REFERENCES "BajarList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Food" ADD CONSTRAINT "Food_listId_fkey" FOREIGN KEY ("listId") REFERENCES "BajarList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_listId_fkey" FOREIGN KEY ("listId") REFERENCES "BajarList"("id") ON DELETE CASCADE ON UPDATE CASCADE;

