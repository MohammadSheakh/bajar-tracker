import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { TaxonomyType } from '@prisma/client';

export class UpdateTaxonomyDto {
  @IsOptional()
  @IsEnum(TaxonomyType)
  type?: TaxonomyType;

  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isGeneral?: boolean;
}
