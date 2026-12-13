import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ApplicationStatus, Prisma } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { generateApiKey, hashApiKey, keyPrefixOf } from '../auth/api-key.util';

@Injectable()
export class ApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  findAll() {
    return this.prisma.application.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        keyPrefix: true,
        status: true,
        createdAt: true,
      },
    });
  }

  async register(name: string, slug: string, actorEmail = 'system') {
    const apiKey = generateApiKey();

    try {
      const application = await this.prisma.application.create({
        data: {
          name,
          slug,
          apiKeyHash: hashApiKey(apiKey),
          keyPrefix: keyPrefixOf(apiKey),
        },
      });

      await this.audit.log({
        actorEmail,
        action: 'APPLICATION_CREATED',
        targetType: 'Application',
        targetId: application.id,
        details: `${application.name} (${application.slug})`,
      });

      return { ...application, apiKey };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(`Application slug "${slug}" is already in use`);
      }
      throw error;
    }
  }

  async setStatus(id: string, status: ApplicationStatus, actorEmail: string) {
    const existing = await this.prisma.application.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Application not found');

    const updated = await this.prisma.application.update({
      where: { id },
      data: { status },
      select: {
        id: true,
        name: true,
        slug: true,
        keyPrefix: true,
        status: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      actorEmail,
      action: 'APPLICATION_STATUS_UPDATED',
      targetType: 'Application',
      targetId: id,
      details: `${updated.name} -> ${status}`,
    });

    return updated;
  }

  async rotateKey(id: string, actorEmail: string) {
    const existing = await this.prisma.application.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Application not found');

    const apiKey = generateApiKey();
    const updated = await this.prisma.application.update({
      where: { id },
      data: {
        apiKeyHash: hashApiKey(apiKey),
        keyPrefix: keyPrefixOf(apiKey),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        keyPrefix: true,
        status: true,
        createdAt: true,
      },
    });

    await this.audit.log({
      actorEmail,
      action: 'APPLICATION_KEY_ROTATED',
      targetType: 'Application',
      targetId: id,
      details: updated.name,
    });

    return { ...updated, apiKey };
  }
}
