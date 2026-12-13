import { Severity } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateRuleDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  eventType!: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  threshold!: number;

  @IsInt()
  @Min(10)
  @Max(86400)
  windowSeconds!: number;

  @IsEnum(Severity)
  severity!: Severity;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsString()
  @MaxLength(500)
  @IsOptional()
  description?: string;
}
