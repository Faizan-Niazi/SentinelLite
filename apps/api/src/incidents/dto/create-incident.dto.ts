import { IncidentPriority } from '@prisma/client';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateIncidentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  title!: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  description?: string;

  @IsEnum(IncidentPriority)
  @IsOptional()
  priority?: IncidentPriority;

  @IsString()
  @IsOptional()
  assignedTo?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  alertIds?: string[];
}
