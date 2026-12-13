import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Severity, AlertStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AlertsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(query: {
    page?: string;
    pageSize?: string;
    q?: string;
    severity?: string;
    status?: string;
  } = {}) {
    const page = Math.max(1, Number.parseInt(query.page ?? '', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.pageSize ?? '', 10) || 15));
    const where: Prisma.AlertWhereInput = {};

    if (query.severity && ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(query.severity)) {
      where.severity = query.severity as Severity;
    }
    if (query.status && ['OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'FALSE_POSITIVE'].includes(query.status)) {
      where.status = query.status as AlertStatus;
    }
    const term = query.q?.trim().slice(0, 200);
    if (term) {
      where.OR = [
        { title: { contains: term, mode: 'insensitive' } },
        { ruleId: { contains: term, mode: 'insensitive' } },
        { description: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.alert.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.alert.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async findOne(id: string) {
    const alert = await this.prisma.alert.findUnique({
      where: { id },
      include: {
        event: {
          include: { application: { select: { name: true, slug: true } } },
        },
        incident: true,
        comments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!alert) throw new NotFoundException('Alert not found');
    return alert;
  }

  // Update workflow status and/or the analyst's triage verdict.
  async update(
    id: string,
    data: { status?: string; disposition?: string },
    actorEmail = 'system',
  ) {
    const alert = await this.prisma.alert.findUnique({ where: { id } });
    if (!alert) throw new NotFoundException('Alert not found');

    // Validate status and disposition transitions
    const statusTransitions: Record<string, string[]> = {
      OPEN: ['ACKNOWLEDGED', 'RESOLVED', 'FALSE_POSITIVE'],
      ACKNOWLEDGED: ['RESOLVED', 'FALSE_POSITIVE'],
      RESOLVED: [],
      FALSE_POSITIVE: [],
    };

    if (data.status && data.status !== alert.status && !statusTransitions[alert.status]?.includes(data.status)) {
      throw new BadRequestException(`Invalid status transition from ${alert.status} to ${data.status}`);
    }

    if (data.disposition === 'FALSE_POSITIVE' && data.status !== 'FALSE_POSITIVE' && alert.status !== 'FALSE_POSITIVE') {
      throw new BadRequestException('FALSE_POSITIVE disposition requires FALSE_POSITIVE status');
    }

    const updatedData: any = {
      ...(data.status ? { status: data.status as any } : {}),
      ...(data.disposition
        ? { disposition: data.disposition as any }
        : {}),
    };

    const updatedAlert = await this.prisma.alert.update({
      where: { id },
      data: updatedData,
    });
    await this.audit.log({
      actorEmail,
      action: 'ALERT_UPDATED',
      targetType: 'Alert',
      targetId: id,
      details: `status=${updatedAlert.status}${updatedAlert.disposition ? `, disposition=${updatedAlert.disposition}` : ''}`,
    });
    return updatedAlert;
  }

  addComment(id: string, author: string, body: string) {
    return this.prisma.alertComment.create({
      data: { alertId: id, author, body },
    });
  }

  // TODO: promote to incident.
}
