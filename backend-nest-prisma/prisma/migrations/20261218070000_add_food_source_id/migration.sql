-- AlterTable
ALTER TABLE "Food" ADD COLUMN "sourceFoodId" TEXT;

-- CreateIndex
CREATE INDEX "Food_userId_sourceFoodId_idx" ON "Food"("userId", "sourceFoodId");

-- AddForeignKey
ALTER TABLE "Food" ADD CONSTRAINT "Food_sourceFoodId_fkey" FOREIGN KEY ("sourceFoodId") REFERENCES "Food"("id") ON DELETE SET NULL ON UPDATE CASCADE;

