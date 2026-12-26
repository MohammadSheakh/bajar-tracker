-- CreateEnum
CREATE TYPE "TaxonomyType" AS ENUM ('SEGMENT', 'CATEGORY', 'MENU');

-- CreateTable
CREATE TABLE "BajarTaxonomy" (
    "id" TEXT NOT NULL,
    "type" "TaxonomyType" NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isGeneral" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "BajarTaxonomy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Food" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "notes" TEXT,
    "taxonomyId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Food_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ingredient" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "brand" TEXT,
    "qualityNote" TEXT,
    "defaultQty" DECIMAL(10,3),
    "unit" TEXT,
    "lastPrice" DECIMAL(10,2),
    "minPrice" DECIMAL(10,2),
    "maxPrice" DECIMAL(10,2),
    "priceUnit" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "isGeneral" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Ingredient_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodIngredient" (
    "foodId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    CONSTRAINT "FoodIngredient_pkey" PRIMARY KEY ("foodId","ingredientId")
);

-- CreateTable
CREATE TABLE "IngredientTaxonomy" (
    "ingredientId" TEXT NOT NULL,
    "taxonomyId" TEXT NOT NULL,
    CONSTRAINT "IngredientTaxonomy_pkey" PRIMARY KEY ("ingredientId","taxonomyId")
);

-- CreateTable
CREATE TABLE "IngredientPriceLog" (
    "id" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "unit" TEXT,
    "marketNote" TEXT,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "IngredientPriceLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BajarTaxonomy_type_sortOrder_idx" ON "BajarTaxonomy"("type", "sortOrder");
CREATE UNIQUE INDEX "BajarTaxonomy_type_slug_key" ON "BajarTaxonomy"("type", "slug");
CREATE INDEX "Food_taxonomyId_idx" ON "Food"("taxonomyId");
CREATE INDEX "Ingredient_name_idx" ON "Ingredient"("name");
CREATE INDEX "Ingredient_brand_idx" ON "Ingredient"("brand");
CREATE INDEX "Ingredient_isGeneral_idx" ON "Ingredient"("isGeneral");
CREATE INDEX "IngredientPriceLog_ingredientId_recordedAt_idx" ON "IngredientPriceLog"("ingredientId", "recordedAt" DESC);

-- AddForeignKey
ALTER TABLE "Food" ADD CONSTRAINT "Food_taxonomyId_fkey" FOREIGN KEY ("taxonomyId") REFERENCES "BajarTaxonomy"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "FoodIngredient" ADD CONSTRAINT "FoodIngredient_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FoodIngredient" ADD CONSTRAINT "FoodIngredient_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IngredientTaxonomy" ADD CONSTRAINT "IngredientTaxonomy_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IngredientTaxonomy" ADD CONSTRAINT "IngredientTaxonomy_taxonomyId_fkey" FOREIGN KEY ("taxonomyId") REFERENCES "BajarTaxonomy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "IngredientPriceLog" ADD CONSTRAINT "IngredientPriceLog_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
