import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';

// Authenticates dashboard users (SOC analysts) via JWT and validates the
// backing UserSession row when Prisma is available and the token carries a jti.
@Injectable()
export class JwtGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers['authorization'] ?? '';
    const token = header.replace(/^Bearer\s+/i, '').trim();

    if (!token) {
      throw new UnauthorizedException('Invalid token');
    }

    let payload: any;
    try {
      // No `secret` override — verification uses the same key JwtModule was
      // configured with, so signing and verifying can never diverge.
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Invalid token');
    }

    // MFA challenge tickets may only be exchanged at /auth/mfa/verify-login.
    if (!payload || payload.purpose === 'mfa_challenge') {
      throw new UnauthorizedException('Invalid token');
    }

    if (this.prisma && typeof payload.jti === 'string' && payload.jti.length > 0) {
      const session = await this.prisma.userSession.findUnique({
        where: { jti: payload.jti },
        include: { user: { select: { isActive: true, email: true, role: true } } },
      });

      const now = new Date();
      if (
        !session ||
        session.revokedAt !== null ||
        session.expiresAt <= now ||
        !session.user?.isActive
      ) {
        throw new UnauthorizedException('Session expired or revoked');
      }

      if (now.getTime() - session.lastSeenAt.getTime() > 60_000) {
        this.prisma.userSession
          .update({
            where: { id: session.id },
            data: { lastSeenAt: now },
          })
          .catch(() => {});
      }

      payload = {
        ...payload,
        email: session.user.email,
        role: session.user.role,
      };
    }

    (req as any).user = payload;
    return true;
  }
}
