import { ListFamilyShareScope } from '@prisma/client';
import { IsArray, IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateListDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsEnum(ListFamilyShareScope)
  familyShareScope?: ListFamilyShareScope;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  sharedMemberIds?: string[];
}
