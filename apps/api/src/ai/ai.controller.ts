import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/jwt.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { getClientIp } from '../auth/rate-limit.guard';
import { AiMode, AiPrivacyMode, AiService } from './ai.service';

@Controller('ai')
@UseGuards(JwtGuard, RolesGuard)
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('config')
  getConfig() {
    return this.ai.getConfig();
  }

  @Patch('config')
  @Roles('ADMIN')
  updateConfig(
    @Body()
    body: {
      mode?: AiMode;
      privacyMode?: AiPrivacyMode;
      geminiApiKey?: string;
      clearApiKey?: boolean;
      model?: string;
      autoBlockTtlMinutes?: number;
      confidenceThreshold?: number;
    },
    @Req() req: Request,
  ) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.ai.updateConfig(body, actorEmail);
  }

  @Get('blocked-ips')
  listBlockedIps() {
    return this.ai.listBlockedIps();
  }

  @Post('blocked-ips')
  @Roles('ADMIN', 'ANALYST')
  blockIp(
    @Body() body: { ipAddress: string; reason: string; ttlMinutes?: number },
    @Req() req: Request,
  ) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.ai.blockIp(
      body.ipAddress,
      body.reason || 'Manually blocked via Sentinel SOAR',
      actorEmail,
      'MANUAL',
      body.ttlMinutes ?? 60,
      getClientIp(req),
    );
  }

  @Delete('blocked-ips/:id')
  @Roles('ADMIN', 'ANALYST')
  unblockIp(@Param('id') id: string, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.ai.unblockIp(id, actorEmail);
  }

  @Post('rules/generate')
  @Roles('ADMIN', 'ANALYST')
  generateRule(@Body() body: { prompt: string }, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.ai.generateRule(body.prompt ?? '', actorEmail);
  }

  @Post('ask')
  ask(@Body() body: { question: string }, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.ai.askAssistant(body.question ?? '', actorEmail, getClientIp(req));
  }
}
