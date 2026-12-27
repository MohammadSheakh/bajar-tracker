import { IsArray, IsBoolean, IsNumber, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const toNullableNumber = ({ value }: { value: unknown }) => {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  return Number(value);
};

export class UpdateIngredientDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  brand?: string | null;

  @IsOptional()
  @IsString()
  qualityNote?: string | null;

  @IsOptional()
  @IsString()
  additionalNote?: string | null;

  @IsOptional()
  @Transform(toNullableNumber)
  @IsNumber()
  @Min(0)
  defaultQty?: number | null;

  @IsOptional()
  @IsString()
  unit?: string | null;

  @IsOptional()
  @Transform(toNullableNumber)
  @IsNumber()
  @Min(0)
  askingPrice?: number | null;

  @IsOptional()
  @Transform(toNullableNumber)
  @IsNumber()
  @Min(0)
  lastPrice?: number | null;

  @IsOptional()
  @Transform(toNullableNumber)
  @IsNumber()
  @Min(0)
  minPrice?: number | null;

  @IsOptional()
  @Transform(toNullableNumber)
  @IsNumber()
  @Min(0)
  maxPrice?: number | null;

  @IsOptional()
  @IsString()
  priceUnit?: string | null;

  @IsOptional()
  @IsBoolean()
  isGeneral?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  taxonomyIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  foodIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  badgeIds?: string[];
}
