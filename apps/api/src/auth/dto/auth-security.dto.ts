import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { UserRole } from '@prisma/client';

const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trimStr = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class VerifyMfaLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2048)
  mfaTicket!: string;

  @Transform(trimStr)
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  code!: string;
}

export class MfaCodeDto {
  @Transform(trimStr)
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  code!: string;
}

export class DisableMfaDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @Transform(trimStr)
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  code!: string;
}

export class RegenerateBackupCodesDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @Transform(trimStr)
  @IsString()
  @MinLength(6)
  @MaxLength(32)
  code!: string;
}

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword!: string;
}

export class CreateUserDto {
  @Transform(trimLower)
  @IsEmail({}, { message: 'Please enter a valid email address' })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @IsEnum(UserRole)
  role!: UserRole;
}

export class UpdateUserDto {
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
