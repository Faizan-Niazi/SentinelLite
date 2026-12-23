import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 15;
const PRUNE_THRESHOLD = 1000;

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

// Sliding-window per-IP rate limiter for authentication endpoints (15/min).
@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly hits = new Map<string, number[]>();

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const now = Date.now();
    const ip = getClientIp(req);
    const route = req.path || req.url || 'auth';
    const key = `${req.method}:${route}:${ip}`;

    if (this.hits.size > PRUNE_THRESHOLD) {
      this.pruneStale(now);
    }

    const timestamps = (this.hits.get(key) ?? []).filter(
      (ts) => now - ts < WINDOW_MS,
    );

    if (timestamps.length >= MAX_ATTEMPTS) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((WINDOW_MS - (now - timestamps[0])) / 1000),
      );
      if (typeof res?.setHeader === 'function') {
        res.setHeader('Retry-After', String(retryAfterSec));
      }
      throw new HttpException(
        'Too many authentication attempts. Please try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    timestamps.push(now);
    this.hits.set(key, timestamps);
    return true;
  }

  private pruneStale(now: number): void {
    for (const [key, timestamps] of this.hits.entries()) {
      const active = timestamps.filter((ts) => now - ts < WINDOW_MS);
      if (active.length === 0) {
        this.hits.delete(key);
      } else {
        this.hits.set(key, active);
      }
    }
  }
}
