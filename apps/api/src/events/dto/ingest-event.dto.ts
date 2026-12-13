import {
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;

// Payload sent by applications to POST /api/v1/events
export class IngestEventDto {
  @IsString()
  @MaxLength(100)
  application!: string; // slug, e.g. "velocity-pickleball"

  @IsString()
  @MaxLength(100)
  event!: string; // event type, e.g. "LOGIN_FAILED"

  @IsOptional()
  @IsIn(SEVERITIES)
  severity?: (typeof SEVERITIES)[number];

  @IsOptional()
  @IsISO8601()
  timestamp?: string;

  @IsOptional() @IsString() @MaxLength(255) userId?: string;
  @IsOptional() @IsString() @MaxLength(254) email?: string;
  @IsOptional() @IsString() @MaxLength(45) ip?: string;
  @IsOptional() @IsString() @MaxLength(500) endpoint?: string;
  @IsOptional() @IsString() @MaxLength(10) method?: string;
  @IsOptional() @IsInt() statusCode?: number;
  @IsOptional() @IsString() @MaxLength(500) userAgent?: string;

  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
