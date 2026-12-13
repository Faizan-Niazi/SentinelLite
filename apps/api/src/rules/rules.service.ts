import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRuleDto } from './dto/create-rule.dto';
import { UpdateRuleDto } from './dto/update-rule.dto';

@Injectable()
export class RulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.detectionRule.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(dto: CreateRuleDto, actorEmail: string) {
    const rule = await this.prisma.detectionRule.create({
      data: {
        name: dto.name,
        eventType: dto.eventType,
        threshold: dto.threshold,
        windowSeconds: dto.windowSeconds,
        severity: dto.severity,
        enabled: dto.enabled ?? true,
        description: dto.description,
      },
    });
    await this.audit.log({
      actorEmail,
      action: 'RULE_CREATED',
      targetType: 'DetectionRule',
      targetId: rule.id,
      details: `${rule.name} (${rule.eventType} >= ${rule.threshold} in ${rule.windowSeconds}s)`,
    });
    return rule;
  }

  async update(id: string, dto: UpdateRuleDto, actorEmail: string) {
    const existing = await this.prisma.detectionRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Rule not found');

    const rule = await this.prisma.detectionRule.update({
      where: { id },
      data: dto,
    });
    await this.audit.log({
      actorEmail,
      action: 'RULE_UPDATED',
      targetType: 'DetectionRule',
      targetId: rule.id,
      details: `${rule.name} (enabled=${rule.enabled})`,
    });
    return rule;
  }

  async remove(id: string, actorEmail: string) {
    const existing = await this.prisma.detectionRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Rule not found');

    await this.prisma.detectionRule.delete({ where: { id } });
    await this.audit.log({
      actorEmail,
      action: 'RULE_DELETED',
      targetType: 'DetectionRule',
      targetId: id,
      details: existing.name,
    });
    return { deleted: true };
  }
}
