import { Severity } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';

export class UpdateRuleDto {
  @IsString()
  @MinLength(2)
  @IsOptional()
  name?: string;

  @IsString()
  @MinLength(2)
  @IsOptional()
  eventType?: string;

  @IsInt()
  @Min(1)
  @Max(1000)
  @IsOptional()
  threshold?: number;

  @IsInt()
  @Min(10)
  @Max(86400)
  @IsOptional()
  windowSeconds?: number;

  @IsEnum(Severity)
  @IsOptional()
  severity?: Severity;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;

  @IsString()
  @IsOptional()
  description?: string;
}
