import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntryInput {
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorEmail: entry.actorEmail,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        details: entry.details,
      },
    });
  }

  async findRecent(query: { limit?: string; page?: string; q?: string } = {}) {
    const page = Math.max(1, Number.parseInt(query.page ?? '', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, Number.parseInt(query.limit ?? '', 10) || 100));
    const term = query.q?.trim().slice(0, 200);
    const where: Prisma.AuditLogWhereInput = term
      ? {
          OR: [
            { actorEmail: { contains: term, mode: 'insensitive' } },
            { action: { contains: term, mode: 'insensitive' } },
            { targetType: { contains: term, mode: 'insensitive' } },
            { details: { contains: term, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  async findMany(
    where: Prisma.AuditLogWhereInput,
    orderBy: Prisma.AuditLogOrderByWithRelationInput,
    pagination: { page: number; pageSize: number },
  ) {
    const { page, pageSize } = pagination;
    const [result, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy,
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      result,
      total,
      page,
      pageSize,
      pageCount: Math.ceil(total / pageSize),
    };
  }
}
