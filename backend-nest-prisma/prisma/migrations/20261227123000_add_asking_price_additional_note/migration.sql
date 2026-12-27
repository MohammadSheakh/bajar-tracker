-- Add askingPrice and additionalNote fields on Ingredient
ALTER TABLE "Ingredient" ADD COLUMN IF NOT EXISTS "askingPrice" DECIMAL(10,2);
ALTER TABLE "Ingredient" ADD COLUMN IF NOT EXISTS "additionalNote" TEXT;

