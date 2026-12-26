-- AlterTable
ALTER TABLE "Food" ADD COLUMN "isPublic" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Food" ADD COLUMN "exploreCategory" TEXT;

-- CreateTable
CREATE TABLE "FoodRating" (
    "id" TEXT NOT NULL,
    "foodId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoodRating_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Food_isPublic_exploreCategory_idx" ON "Food"("isPublic", "exploreCategory");

-- CreateIndex
CREATE INDEX "FoodRating_foodId_idx" ON "FoodRating"("foodId");

-- CreateIndex
CREATE UNIQUE INDEX "FoodRating_foodId_userId_key" ON "FoodRating"("foodId", "userId");

-- AddForeignKey
ALTER TABLE "FoodRating" ADD CONSTRAINT "FoodRating_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodRating" ADD CONSTRAINT "FoodRating_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

