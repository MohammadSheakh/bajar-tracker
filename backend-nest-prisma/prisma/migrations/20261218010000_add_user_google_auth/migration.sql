-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "googleId" TEXT,
    "name" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- DropIndex
DROP INDEX "BajarTaxonomy_type_slug_key";

-- DropIndex
DROP INDEX "BajarTaxonomy_type_sortOrder_idx";

-- AlterTable
ALTER TABLE "BajarTaxonomy" ADD COLUMN "userId" TEXT;

-- AlterTable
ALTER TABLE "Food" ADD COLUMN "userId" TEXT;

-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN "userId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_googleId_key" ON "User"("googleId");

-- CreateIndex
CREATE INDEX "BajarTaxonomy_userId_type_sortOrder_idx" ON "BajarTaxonomy"("userId", "type", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "BajarTaxonomy_userId_type_slug_key" ON "BajarTaxonomy"("userId", "type", "slug");

-- CreateIndex
CREATE INDEX "Food_userId_idx" ON "Food"("userId");

-- CreateIndex
CREATE INDEX "Ingredient_userId_idx" ON "Ingredient"("userId");

-- AddForeignKey
ALTER TABLE "BajarTaxonomy" ADD CONSTRAINT "BajarTaxonomy_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Food" ADD CONSTRAINT "Food_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

