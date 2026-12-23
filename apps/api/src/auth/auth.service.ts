import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UserRole } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from './password.util';
import { renderQrSvg } from './qr-svg.util';
import {
  buildOtpauthUrl,
  consumeBackupCode,
  decryptSecret,
  encryptSecret,
  generateBackupCodes,
  generateTotpSecret,
  hashBackupCode,
  verifyTotpCode,
} from './totp.util';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60_000;
const SESSION_TTL_MS = 12 * 60 * 60_000;
const ACCESS_EXPIRES_IN = '12h';
const MFA_CHALLENGE_EXPIRES_IN = '5m';

export interface RequestMeta {
  ipAddress: string;
  userAgent: string | null;
}

export interface JwtUserPayload {
  sub: string;
  email: string;
  role: UserRole;
  jti?: string;
  purpose?: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  mfaEnabled: boolean;
  failedLoginAttempts: number;
  lockedUntil: Date | null;
  lastLoginAt: Date | null;
  lastLoginIp: string | null;
  createdAt: Date;
  activeSessions: number;
}

const ADMIN_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  isActive: true,
  mfaEnabled: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  lastLoginAt: true,
  lastLoginIp: true,
  createdAt: true,
} as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  private async recordFailedAttempt(
    user: { id: string; email: string; failedLoginAttempts: number },
    auditAction: 'USER_LOGIN_FAILED' | 'MFA_FAILED',
    meta: RequestMeta,
  ): Promise<void> {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: nextAttempts,
        ...(shouldLock ? { lockedUntil: new Date(Date.now() + LOCKOUT_MS) } : {}),
      },
    });

    if (shouldLock) {
      await this.audit.log({
        actorEmail: user.email,
        action: 'ACCOUNT_LOCKED',
        targetType: 'User',
        targetId: user.id,
        details: `Locked for 15 minutes after ${nextAttempts} failed attempts (IP: ${meta.ipAddress})`,
      });
    }

    await this.audit.log({
      actorEmail: user.email,
      action: auditAction,
      targetType: 'User',
      targetId: user.id,
      details: `Attempt ${nextAttempts}/${MAX_FAILED_ATTEMPTS} from ${meta.ipAddress}`,
    });
  }

  private async issueSession(
    user: { id: string; email: string; role: UserRole; mfaEnabled: boolean },
    meta: RequestMeta,
  ): Promise<{ token: string; sessionId: string }> {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    const jti = randomUUID();

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        lastLoginIp: meta.ipAddress,
      },
    });

    const session = await this.prisma.userSession.create({
      data: {
        userId: user.id,
        jti,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        expiresAt,
      },
    });

    const token = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
        jti,
        purpose: 'access',
      },
      { expiresIn: ACCESS_EXPIRES_IN },
    );

    return { token, sessionId: session.id };
  }

  private assertNotDeactivatedOrLocked(user: {
    isActive: boolean;
    lockedUntil: Date | null;
  }): void {
    if (!user.isActive) {
      throw new ForbiddenException(
        'Account is deactivated. Contact an administrator.',
      );
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(
        'Account locked due to repeated failed attempts. Try again later.',
        423,
      );
    }
  }

  private verifyTotpOrBackup(
    code: string,
    mfaSecretEncrypted: string,
    mfaBackupCodes: string[],
  ): { ok: boolean; usedBackup: boolean; remaining: string[] } {
    const cleaned = code.replace(/\s+/g, '');
    if (/^\d{6}$/.test(cleaned)) {
      const secret = decryptSecret(mfaSecretEncrypted);
      if (verifyTotpCode(secret, cleaned)) {
        return { ok: true, usedBackup: false, remaining: mfaBackupCodes };
      }
      return { ok: false, usedBackup: false, remaining: mfaBackupCodes };
    }

    const backup = consumeBackupCode(code, mfaBackupCodes);
    return {
      ok: backup.matched,
      usedBackup: backup.matched,
      remaining: backup.remaining,
    };
  }

  // Authenticate a dashboard user and either mint a session JWT or issue an MFA challenge.
  async login(email: string, password: string, meta: RequestMeta) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      await this.audit.log({
        actorEmail: email,
        action: 'USER_LOGIN_FAILED',
        targetType: 'User',
        details: `Unknown email from ${meta.ipAddress}`,
      });
      throw new UnauthorizedException('Invalid email or password');
    }

    if (!user.isActive) {
      await this.audit.log({
        actorEmail: user.email,
        action: 'USER_LOGIN_FAILED',
        targetType: 'User',
        targetId: user.id,
        details: `Deactivated account login attempt from ${meta.ipAddress}`,
      });
    }
    this.assertNotDeactivatedOrLocked(user);

    const passwordValid = await verifyPassword(password, user.password);
    if (!passwordValid) {
      await this.recordFailedAttempt(user, 'USER_LOGIN_FAILED', meta);
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.mfaEnabled) {
      const mfaTicket = await this.jwt.signAsync(
        {
          sub: user.id,
          email: user.email,
          role: user.role,
          purpose: 'mfa_challenge',
        },
        { expiresIn: MFA_CHALLENGE_EXPIRES_IN },
      );

      await this.audit.log({
        actorEmail: user.email,
        action: 'MFA_CHALLENGE_ISSUED',
        targetType: 'User',
        targetId: user.id,
        details: `IP: ${meta.ipAddress}`,
      });

      return {
        mfaRequired: true,
        mfaTicket,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          mfaEnabled: true,
        },
      };
    }

    const { token, sessionId } = await this.issueSession(user, meta);

    await this.audit.log({
      actorEmail: user.email,
      action: 'USER_LOGIN',
      targetType: 'User',
      targetId: user.id,
      details: `Role: ${user.role}, IP: ${meta.ipAddress}`,
    });

    return {
      mfaRequired: false,
      token,
      sessionId,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        mfaEnabled: false,
      },
    };
  }

  // Exchange an MFA challenge ticket + TOTP/backup code for an access JWT + session.
  async verifyMfaLogin(mfaTicket: string, code: string, meta: RequestMeta) {
    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(mfaTicket);
    } catch {
      throw new UnauthorizedException('Invalid or expired MFA challenge');
    }

    if (!payload || payload.purpose !== 'mfa_challenge' || !payload.sub) {
      throw new UnauthorizedException('Invalid or expired MFA challenge');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      throw new UnauthorizedException('Invalid authentication code');
    }

    this.assertNotDeactivatedOrLocked(user);

    if (!user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new UnauthorizedException('MFA is not enabled for this account');
    }

    const result = this.verifyTotpOrBackup(
      code,
      user.mfaSecretEncrypted,
      user.mfaBackupCodes,
    );

    if (!result.ok) {
      await this.recordFailedAttempt(user, 'MFA_FAILED', meta);
      throw new UnauthorizedException('Invalid authentication code');
    }

    if (result.usedBackup) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { mfaBackupCodes: result.remaining },
      });
      await this.audit.log({
        actorEmail: user.email,
        action: 'MFA_BACKUP_CODE_USED',
        targetType: 'User',
        targetId: user.id,
        details: `${result.remaining.length} backup code(s) remaining`,
      });
    }

    const { token, sessionId } = await this.issueSession(user, meta);

    await this.audit.log({
      actorEmail: user.email,
      action: 'MFA_LOGIN_VERIFIED',
      targetType: 'User',
      targetId: user.id,
      details: `Method: ${result.usedBackup ? 'backup_code' : 'totp'}, IP: ${meta.ipAddress}`,
    });

    return {
      token,
      sessionId,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        mfaEnabled: true,
      },
    };
  }

  async logout(actor: JwtUserPayload) {
    if (actor.jti) {
      await this.prisma.userSession.updateMany({
        where: { jti: actor.jti, userId: actor.sub, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      actorEmail: actor.email,
      action: 'USER_LOGOUT',
      targetType: 'User',
      targetId: actor.sub,
    });

    return { ok: true };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        mfaEnabled: true,
        mfaBackupCodes: true,
        lastLoginAt: true,
        lastLoginIp: true,
        createdAt: true,
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User not found or deactivated');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      mfaEnabled: user.mfaEnabled,
      backupCodesRemaining: user.mfaBackupCodes.length,
      lastLoginAt: user.lastLoginAt,
      lastLoginIp: user.lastLoginIp,
      createdAt: user.createdAt,
    };
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const secret = generateTotpSecret();
    const encrypted = encryptSecret(secret);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaPendingSecretEncrypted: encrypted },
    });

    const otpauthUrl = buildOtpauthUrl(user.email, secret, 'SentinelLite');
    const qrSvg = renderQrSvg(otpauthUrl);

    return { secret, otpauthUrl, qrSvg };
  }

  async enableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, mfaPendingSecretEncrypted: true },
    });

    if (!user || !user.mfaPendingSecretEncrypted) {
      throw new BadRequestException(
        'No MFA setup in progress. Start setup first.',
      );
    }

    const pendingSecret = decryptSecret(user.mfaPendingSecretEncrypted);
    if (!verifyTotpCode(pendingSecret, code)) {
      throw new UnauthorizedException('Invalid authentication code');
    }

    const backupCodes = generateBackupCodes(8);
    const hashedCodes = backupCodes.map(hashBackupCode);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        mfaEnabled: true,
        mfaSecretEncrypted: user.mfaPendingSecretEncrypted,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodes: hashedCodes,
      },
    });

    await this.audit.log({
      actorEmail: user.email,
      action: 'MFA_ENABLED',
      targetType: 'User',
      targetId: user.id,
      details: 'TOTP enabled with 8 backup codes generated',
    });

    return { enabled: true, backupCodes };
  }

  async disableMfa(userId: string, password: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new BadRequestException('MFA is not currently enabled.');
    }

    if (!(await verifyPassword(password, user.password))) {
      throw new UnauthorizedException('Invalid password');
    }

    const result = this.verifyTotpOrBackup(
      code,
      user.mfaSecretEncrypted,
      user.mfaBackupCodes,
    );
    if (!result.ok) {
      throw new UnauthorizedException('Invalid authentication code');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodes: [],
      },
    });

    await this.audit.log({
      actorEmail: user.email,
      action: 'MFA_DISABLED',
      targetType: 'User',
      targetId: user.id,
    });

    return { enabled: false };
  }

  async regenerateBackupCodes(userId: string, password: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaEnabled || !user.mfaSecretEncrypted) {
      throw new BadRequestException('MFA is not currently enabled.');
    }

    if (!(await verifyPassword(password, user.password))) {
      throw new UnauthorizedException('Invalid password');
    }

    const secret = decryptSecret(user.mfaSecretEncrypted);
    if (!verifyTotpCode(secret, code)) {
      throw new UnauthorizedException('Invalid authentication code');
    }

    const backupCodes = generateBackupCodes(8);
    const hashedCodes = backupCodes.map(hashBackupCode);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaBackupCodes: hashedCodes },
    });

    await this.audit.log({
      actorEmail: user.email,
      action: 'MFA_BACKUP_CODES_REGENERATED',
      targetType: 'User',
      targetId: user.id,
      details: 'Replaced backup codes with 8 fresh codes',
    });

    return { backupCodes };
  }

  async changePassword(
    actor: JwtUserPayload,
    currentPassword: string,
    newPassword: string,
  ) {
    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      throw new BadRequestException(strengthError);
    }

    const user = await this.prisma.user.findUnique({ where: { id: actor.sub } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (!(await verifyPassword(currentPassword, user.password))) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    const newHash = await hashPassword(newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { password: newHash },
    });

    await this.prisma.userSession.updateMany({
      where: {
        userId: user.id,
        revokedAt: null,
        ...(actor.jti ? { jti: { not: actor.jti } } : {}),
      },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorEmail: user.email,
      action: 'PASSWORD_CHANGED',
      targetType: 'User',
      targetId: user.id,
      details: 'Revoked all other active sessions',
    });

    return { updated: true };
  }

  async listSessions(actor: JwtUserPayload) {
    const sessions = await this.prisma.userSession.findMany({
      where: {
        userId: actor.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { lastSeenAt: 'desc' },
    });

    return sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      expiresAt: s.expiresAt,
      isCurrent: Boolean(actor.jti && s.jti === actor.jti),
    }));
  }

  async revokeSession(actor: JwtUserPayload, sessionId: string) {
    const session = await this.prisma.userSession.findFirst({
      where: { id: sessionId, userId: actor.sub, revokedAt: null },
    });

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    await this.prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorEmail: actor.email,
      action: 'SESSION_REVOKED',
      targetType: 'UserSession',
      targetId: session.id,
      details: `IP: ${session.ipAddress ?? 'unknown'}`,
    });

    return { revoked: true };
  }

  async revokeOtherSessions(actor: JwtUserPayload) {
    const result = await this.prisma.userSession.updateMany({
      where: {
        userId: actor.sub,
        revokedAt: null,
        ...(actor.jti ? { jti: { not: actor.jti } } : {}),
      },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorEmail: actor.email,
      action: 'SESSIONS_REVOKED_OTHERS',
      targetType: 'User',
      targetId: actor.sub,
      details: `Revoked ${result.count} session(s)`,
    });

    return { revokedCount: result.count };
  }

  listUsers() {
    return this.prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, email: true, role: true },
      orderBy: { email: 'asc' },
    });
  }

  // ── Admin IAM (/api/v1/users) ───────────────────────────────────────────

  private async toAdminUserRecord(user: {
    id: string;
    email: string;
    role: UserRole;
    isActive: boolean;
    mfaEnabled: boolean;
    failedLoginAttempts: number;
    lockedUntil: Date | null;
    lastLoginAt: Date | null;
    lastLoginIp: string | null;
    createdAt: Date;
  }): Promise<AdminUserRecord> {
    const activeSessions = await this.prisma.userSession.count({
      where: {
        userId: user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    return {
      ...user,
      activeSessions,
    };
  }

  async listAdminUsers(): Promise<AdminUserRecord[]> {
    const now = new Date();
    const users = await this.prisma.user.findMany({
      select: {
        ...ADMIN_USER_SELECT,
        _count: {
          select: {
            sessions: {
              where: { revokedAt: null, expiresAt: { gt: now } },
            },
          },
        },
      },
      orderBy: { email: 'asc' },
    });

    return users.map(({ _count, ...user }) => ({
      ...user,
      activeSessions: _count.sessions,
    }));
  }

  async createAdminUser(
    actor: JwtUserPayload,
    email: string,
    password: string,
    role: UserRole,
  ): Promise<AdminUserRecord> {
    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
      throw new BadRequestException(strengthError);
    }

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('A user with this email already exists.');
    }

    const created = await this.prisma.user.create({
      data: {
        email,
        password: await hashPassword(password),
        role,
      },
      select: ADMIN_USER_SELECT,
    });

    await this.audit.log({
      actorEmail: actor.email,
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: created.id,
      details: `Created ${created.email} with role ${created.role}`,
    });

    return { ...created, activeSessions: 0 };
  }

  async updateAdminUser(
    actor: JwtUserPayload,
    id: string,
    updates: { role?: UserRole; isActive?: boolean },
  ): Promise<AdminUserRecord> {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    if (id === actor.sub && updates.role && updates.role !== 'ADMIN') {
      throw new BadRequestException(
        'You cannot demote your own admin account.',
      );
    }
    if (id === actor.sub && updates.isActive === false) {
      throw new BadRequestException(
        'You cannot deactivate your own account.',
      );
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(updates.role !== undefined ? { role: updates.role } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
      },
      select: ADMIN_USER_SELECT,
    });

    if (updates.isActive === false) {
      await this.prisma.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await this.audit.log({
      actorEmail: actor.email,
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: updated.id,
      details: `Updated ${updated.email} (role=${updated.role}, isActive=${updated.isActive})`,
    });

    return this.toAdminUserRecord(updated);
  }

  async unlockAdminUser(
    actor: JwtUserPayload,
    id: string,
  ): Promise<AdminUserRecord> {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
      select: ADMIN_USER_SELECT,
    });

    await this.audit.log({
      actorEmail: actor.email,
      action: 'USER_UNLOCKED',
      targetType: 'User',
      targetId: updated.id,
      details: `Unlocked ${updated.email}`,
    });

    return this.toAdminUserRecord(updated);
  }

  async resetAdminUserMfa(
    actor: JwtUserPayload,
    id: string,
  ): Promise<AdminUserRecord> {
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) {
      throw new NotFoundException('User not found');
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        mfaEnabled: false,
        mfaSecretEncrypted: null,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodes: [],
      },
      select: ADMIN_USER_SELECT,
    });

    await this.prisma.userSession.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.audit.log({
      actorEmail: actor.email,
      action: 'USER_MFA_RESET',
      targetType: 'User',
      targetId: updated.id,
      details: `Reset MFA and revoked sessions for ${updated.email}`,
    });

    return this.toAdminUserRecord(updated);
  }
}
