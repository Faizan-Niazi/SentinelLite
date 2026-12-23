import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService, JwtUserPayload, RequestMeta } from './auth.service';
import {
  ChangePasswordDto,
  DisableMfaDto,
  MfaCodeDto,
  RegenerateBackupCodesDto,
  VerifyMfaLoginDto,
} from './dto/auth-security.dto';
import { LoginDto } from './dto/login.dto';
import { JwtGuard } from './jwt.guard';
import { AuthRateLimitGuard, getClientIp } from './rate-limit.guard';

function extractMeta(req: Request): RequestMeta {
  const ua = req.headers['user-agent'];
  return {
    ipAddress: getClientIp(req),
    userAgent: typeof ua === 'string' ? ua.slice(0, 512) : null,
  };
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Exchange email + password for a JWT or an MFA challenge ticket.
  @Post('login')
  @UseGuards(AuthRateLimitGuard)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto.email, dto.password, extractMeta(req));
  }

  // Complete login with a TOTP or single-use backup code.
  @Post('mfa/verify-login')
  @UseGuards(AuthRateLimitGuard)
  verifyMfaLogin(@Body() dto: VerifyMfaLoginDto, @Req() req: Request) {
    return this.auth.verifyMfaLogin(dto.mfaTicket, dto.code, extractMeta(req));
  }

  // Revoke the current session token.
  @Post('logout')
  @UseGuards(JwtGuard)
  logout(@Req() req: Request) {
    return this.auth.logout((req as any).user as JwtUserPayload);
  }

  // Resolve the current user profile from the database.
  @Get('me')
  @UseGuards(JwtGuard)
  me(@Req() req: Request) {
    const user = (req as any).user as JwtUserPayload;
    return this.auth.me(user.sub);
  }

  // Start TOTP enrollment: generates secret + otpauth URI + inline SVG QR code.
  @Post('mfa/setup')
  @UseGuards(JwtGuard)
  setupMfa(@Req() req: Request) {
    const user = (req as any).user as JwtUserPayload;
    return this.auth.setupMfa(user.sub);
  }

  // Confirm TOTP setup and issue 8 single-use backup codes.
  @Post('mfa/enable')
  @UseGuards(JwtGuard)
  enableMfa(@Body() dto: MfaCodeDto, @Req() req: Request) {
    const user = (req as any).user as JwtUserPayload;
    return this.auth.enableMfa(user.sub, dto.code);
  }

  // Disable MFA after verifying password + current TOTP or backup code.
  @Post('mfa/disable')
  @UseGuards(JwtGuard)
  disableMfa(@Body() dto: DisableMfaDto, @Req() req: Request) {
    const user = (req as any).user as JwtUserPayload;
    return this.auth.disableMfa(user.sub, dto.password, dto.code);
  }

  // Replace backup codes after verifying password + TOTP code.
  @Post('mfa/regenerate-backup-codes')
  @UseGuards(JwtGuard)
  regenerateBackupCodes(
    @Body() dto: RegenerateBackupCodesDto,
    @Req() req: Request,
  ) {
    const user = (req as any).user as JwtUserPayload;
    return this.auth.regenerateBackupCodes(user.sub, dto.password, dto.code);
  }

  // Rotate password and revoke all other active sessions.
  @Post('change-password')
  @UseGuards(JwtGuard)
  changePassword(@Body() dto: ChangePasswordDto, @Req() req: Request) {
    const user = (req as any).user as JwtUserPayload;
    return this.auth.changePassword(user, dto.currentPassword, dto.newPassword);
  }

  // List active sessions for the authenticated user.
  @Get('sessions')
  @UseGuards(JwtGuard)
  sessions(@Req() req: Request) {
    return this.auth.listSessions((req as any).user as JwtUserPayload);
  }

  // Revoke all sessions except the current one.
  @Post('sessions/revoke-others')
  @UseGuards(JwtGuard)
  revokeOtherSessions(@Req() req: Request) {
    return this.auth.revokeOtherSessions((req as any).user as JwtUserPayload);
  }

  // Revoke a specific session owned by the authenticated user.
  @Delete('sessions/:id')
  @UseGuards(JwtGuard)
  revokeSession(@Param('id') id: string, @Req() req: Request) {
    return this.auth.revokeSession((req as any).user as JwtUserPayload, id);
  }

  // List active users for incident assignment.
  @Get('users')
  @UseGuards(JwtGuard)
  users() {
    return this.auth.listUsers();
  }
}
