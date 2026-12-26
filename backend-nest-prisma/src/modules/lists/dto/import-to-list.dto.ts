import { IsArray, IsOptional, IsString } from 'class-validator';

export class ImportToListDto {
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  groupIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  foodIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ingredientIds?: string[];
}

