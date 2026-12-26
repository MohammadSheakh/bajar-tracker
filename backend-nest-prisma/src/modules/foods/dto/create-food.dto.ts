import { IsArray, IsBoolean, IsOptional, IsString, Matches, MinLength } from 'class-validator';

const YOUTUBE_URL_REGEX = /^https?:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//i;

export class CreateFoodDto {
  @IsString()
  @MinLength(1)
  name: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Matches(YOUTUBE_URL_REGEX, { each: true, message: 'Each video link must be a valid YouTube URL' })
  youtubeUrls?: string[];

  @IsOptional()
  @IsString()
  taxonomyId?: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsString()
  exploreCategory?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ingredientIds?: string[];

  @IsOptional()
  @IsString()
  listId?: string;
}
