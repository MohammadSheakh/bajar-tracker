import { IsArray, IsBoolean, IsOptional, IsString, Matches, MinLength, ValidateIf } from 'class-validator';

const YOUTUBE_URL_REGEX = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i;

export class UpdateFoodDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  name?: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Matches(YOUTUBE_URL_REGEX, { each: true, message: 'Each video link must be a valid YouTube URL' })
  youtubeUrls?: string[];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  taxonomyId?: string | null;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  exploreCategory?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ingredientIds?: string[];
}
