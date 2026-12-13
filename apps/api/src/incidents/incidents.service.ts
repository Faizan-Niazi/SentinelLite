import { Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateIncidentDto } from './dto/create-incident.dto';
import { UpdateIncidentDto } from './dto/update-incident.dto';

@Injectable()
export class IncidentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.incident.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        assignee: { select: { id: true, email: true, role: true } },
        _count: { select: { alerts: true, comments: true } },
      },
    });
  }

  async findOne(id: string) {
    const incident = await this.prisma.incident.findUnique({
      where: { id },
      include: {
        assignee: { select: { id: true, email: true, role: true } },
        alerts: { orderBy: { createdAt: 'desc' } },
        comments: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  async create(dto: CreateIncidentDto, actorEmail: string) {
    if (dto.assignedTo) {
      const assignee = await this.prisma.user.findUnique({ where: { id: dto.assignedTo } });
      if (!assignee) throw new NotFoundException('Assigned user not found');
    }

    const incident = await this.prisma.incident.create({
      data: {
        title: dto.title,
        description: dto.description,
        priority: dto.priority ?? 'MEDIUM',
        assignedTo: dto.assignedTo || null,
        ...(dto.alertIds?.length
          ? { alerts: { connect: dto.alertIds.map((id) => ({ id })) } }
          : {}),
      },
      include: {
        assignee: { select: { id: true, email: true, role: true } },
        _count: { select: { alerts: true, comments: true } },
      },
    });

    await this.audit.log({
      actorEmail,
      action: 'INCIDENT_CREATED',
      targetType: 'Incident',
      targetId: incident.id,
      details: incident.title,
    });

    return incident;
  }

  async update(id: string, dto: UpdateIncidentDto, actorEmail: string) {
    const existing = await this.prisma.incident.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Incident not found');

    if (dto.assignedTo) {
      const assignee = await this.prisma.user.findUnique({ where: { id: dto.assignedTo } });
      if (!assignee) throw new NotFoundException('Assigned user not found');
    }

    const incident = await this.prisma.incident.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.assignedTo !== undefined
          ? { assignedTo: dto.assignedTo || null }
          : {}),
      },
      include: {
        assignee: { select: { id: true, email: true, role: true } },
        alerts: { orderBy: { createdAt: 'desc' } },
        comments: { orderBy: { createdAt: 'asc' } },
      },
    });

    await this.audit.log({
      actorEmail,
      action: 'INCIDENT_UPDATED',
      targetType: 'Incident',
      targetId: incident.id,
      details: `status=${incident.status}, priority=${incident.priority}`,
    });

    return incident;
  }

  async addComment(id: string, author: string, body: string) {
    const existing = await this.prisma.incident.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Incident not found');

    const comment = await this.prisma.incidentComment.create({
      data: { incidentId: id, author, body },
    });

    await this.audit.log({
      actorEmail: author,
      action: 'INCIDENT_COMMENTED',
      targetType: 'Incident',
      targetId: id,
      details: body.slice(0, 80),
    });

    return comment;
  }
}
