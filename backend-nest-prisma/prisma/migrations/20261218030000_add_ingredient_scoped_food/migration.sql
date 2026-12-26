-- AlterTable
ALTER TABLE "Ingredient" ADD COLUMN "scopedFoodId" TEXT;

-- CreateIndex
CREATE INDEX "Ingredient_scopedFoodId_idx" ON "Ingredient"("scopedFoodId");

-- AddForeignKey
ALTER TABLE "Ingredient" ADD CONSTRAINT "Ingredient_scopedFoodId_fkey" FOREIGN KEY ("scopedFoodId") REFERENCES "Food"("id") ON DELETE CASCADE ON UPDATE CASCADE;

