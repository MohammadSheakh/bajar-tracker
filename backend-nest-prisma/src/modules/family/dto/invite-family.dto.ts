import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail } from 'class-validator';
import { Transform } from 'class-transformer';

export class InviteFamilyDto {
  @Transform(({ value }) =>
    Array.isArray(value)
      ? Array.from(new Set(value.map((v) => String(v).trim().toLowerCase()).filter(Boolean)))
      : value,
  )
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @IsEmail({}, { each: true })
  emails!: string[];
}

