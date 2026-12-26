import { IsArray, IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateListDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  importGroupIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  importFoodIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  importIngredientIds?: string[];
}
