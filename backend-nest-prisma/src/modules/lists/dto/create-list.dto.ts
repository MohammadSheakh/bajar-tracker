import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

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
}

