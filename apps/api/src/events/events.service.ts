import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, Severity } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DetectionService } from '../detection/detection.service';
import { IngestEventDto } from './dto/ingest-event.dto';

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly detection: DetectionService,
  ) {}

  // Normalize + persist an incoming event, then hand it to the detection engine.
  async ingest(dto: IngestEventDto, applicationId: string) {
    if (dto.ip) {
      const blocked = await this.prisma.blockedIp.findFirst({
        where: {
          ipAddress: dto.ip.trim(),
          releasedAt: null,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { id: true, reason: true },
      });
      if (blocked) {
        throw new ForbiddenException(`IP address ${dto.ip} is blocked by Sentinel SOAR`);
      }
    }

    const metadata: Record<string, unknown> = { ...(dto.metadata ?? {}) };

    const event = await this.prisma.securityEvent.create({
      data: {
        applicationId,
        eventType: dto.event,
        severity: dto.severity ?? 'LOW',
        userId: dto.userId,
        email: dto.email,
        ipAddress: dto.ip,
        endpoint: dto.endpoint,
        method: dto.method,
        statusCode: dto.statusCode,
        userAgent: dto.userAgent,
        timestamp: dto.timestamp ? new Date(dto.timestamp) : new Date(),
        metadata: metadata as object,
      },
    });

    await this.detection.evaluate(event);

    return event;
  }

  // Paginated search over the full event stream. Filtering happens in the
  // database so results aren't limited to a recently-loaded window.
  // Params: page, pageSize, q (free text), application (slug), severity, eventType.
  async search(query: Record<string, string>) {
    const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number.parseInt(query.pageSize, 10) || 25),
    );

    const where: Prisma.SecurityEventWhereInput = {};
    if (query.application) where.application = { slug: query.application };
    if (query.eventType) where.eventType = query.eventType;
    if (
      query.severity &&
      (Object.values(Severity) as string[]).includes(query.severity)
    ) {
      where.severity = query.severity as Severity;
    }
    const term = query.q?.trim().slice(0, 200);
    if (term) {
      where.OR = [
        { eventType: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { userId: { contains: term, mode: 'insensitive' } },
        { ipAddress: { contains: term, mode: 'insensitive' } },
        { application: { name: { contains: term, mode: 'insensitive' } } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.securityEvent.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          application: { select: { name: true, slug: true } },
        },
      }),
      this.prisma.securityEvent.count({ where }),
    ]);

    return { items, total, page, pageSize };
  }

  // Distinct values for the dashboard's filter dropdowns. Needed because the
  // paginated list no longer contains every event type / application.
  async facets() {
    const [types, applications] = await Promise.all([
      this.prisma.securityEvent.findMany({
        distinct: ['eventType'],
        select: { eventType: true },
        orderBy: { eventType: 'asc' },
      }),
      this.prisma.application.findMany({
        select: { name: true, slug: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { eventTypes: types.map((t) => t.eventType), applications };
  }

  // Full event detail + correlated events from the same IP/actor + alerts.
  async findOne(id: string) {
    const event = await this.prisma.securityEvent.findUnique({
      where: { id },
      include: {
        application: { select: { name: true, slug: true } },
        alerts: {
          orderBy: { createdAt: 'desc' },
          include: { incident: true },
        },
      },
    });
    if (!event) throw new NotFoundException('Event not found');

    const related = await this.prisma.securityEvent.findMany({
      where: {
        id: { not: event.id },
        applicationId: event.applicationId,
        OR: [
          ...(event.ipAddress ? [{ ipAddress: event.ipAddress }] : []),
          ...(event.email ? [{ email: event.email }] : []),
        ],
      },
      orderBy: { timestamp: 'desc' },
      take: 15,
      include: { application: { select: { name: true, slug: true } } },
    });

    return { event, related };
  }
}
