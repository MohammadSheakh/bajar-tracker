-- AlterTable
ALTER TABLE "Food" ADD COLUMN "isShared" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Food" ADD COLUMN "shareToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Food_shareToken_key" ON "Food"("shareToken");

