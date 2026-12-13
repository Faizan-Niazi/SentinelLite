import { Injectable, Logger } from '@nestjs/common';
import { SecurityEvent } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DETECTION_RULES } from './rules';
import { DedupeKey } from './detection-rule.interface';

const DEFAULT_COOLDOWN_MS = 15 * 60_000; // 15 minutes

@Injectable()
export class DetectionService {
  private readonly logger = new Logger(DetectionService.name);

  constructor(private readonly prisma: PrismaService) {}

  // Runs built-in rules and enabled DB threshold rules against the incoming
  // event, raising alerts on matches while preventing duplicate open alerts.
  async evaluate(event: SecurityEvent): Promise<void> {
    for (const rule of DETECTION_RULES) {
      try {
        const match = await rule.evaluate(event, this.prisma);
        if (!match) continue;

        if (
          match.dedupe &&
          (await this.isDuplicate(rule.id, match.dedupe, event.applicationId))
        ) {
          this.logger.debug(
            `Deduped ${rule.id} for ${match.dedupe.field}=${match.dedupe.value}`,
          );
          continue;
        }

        await this.prisma.alert.create({
          data: {
            title: match.title,
            severity: match.severity,
            description: match.description,
            ruleId: rule.id,
            eventId: event.id,
          },
        });
        this.logger.warn(`Alert raised by ${rule.id}: ${match.title}`);
      } catch (err) {
        this.logger.error(`Rule ${rule.id} failed`, err as Error);
      }
    }

    await this.evaluateDynamicRules(event);
  }

  private async evaluateDynamicRules(event: SecurityEvent): Promise<void> {
    const rules = await this.prisma.detectionRule.findMany({
      where: { enabled: true, eventType: event.eventType },
    });

    for (const rule of rules) {
      try {
        const since = new Date(
          event.timestamp.getTime() - rule.windowSeconds * 1000,
        );
        const count = await this.prisma.securityEvent.count({
          where: {
            applicationId: event.applicationId,
            eventType: event.eventType,
            ...(event.ipAddress ? { ipAddress: event.ipAddress } : {}),
            timestamp: { gte: since },
          },
        });

        if (count < rule.threshold) continue;

        const ruleKey = `rule:${rule.id}`;
        const dedupe: DedupeKey | undefined = event.ipAddress
          ? {
              field: 'ipAddress',
              value: event.ipAddress,
              windowMs: rule.windowSeconds * 1000,
            }
          : undefined;

        if (
          dedupe &&
          (await this.isDuplicate(ruleKey, dedupe, event.applicationId))
        ) {
          continue;
        }

        await this.prisma.alert.create({
          data: {
            title: `${rule.name}${event.ipAddress ? ` from ${event.ipAddress}` : ''}`,
            severity: rule.severity,
            description:
              rule.description ??
              `Threshold exceeded: ${count} ${event.eventType} events within ${rule.windowSeconds}s.`,
            ruleId: ruleKey,
            eventId: event.id,
          },
        });
        this.logger.warn(`Dynamic rule "${rule.name}" raised an alert`);
      } catch (err) {
        this.logger.error(`Dynamic rule ${rule.id} failed`, err as Error);
      }
    }
  }

  // Prevents duplicate alerts for the same rule + entity within the same
  // application when an open alert already exists or fired within cooldown.
  private async isDuplicate(
    ruleId: string,
    dedupe: DedupeKey,
    applicationId: string,
  ): Promise<boolean> {
    const windowMs = dedupe.windowMs ?? DEFAULT_COOLDOWN_MS;
    const existing = await this.prisma.alert.findFirst({
      where: {
        ruleId,
        OR: [
          { status: 'OPEN' },
          { createdAt: { gte: new Date(Date.now() - windowMs) } },
        ],
        event: { is: { applicationId, [dedupe.field]: dedupe.value } as any },
      },
      select: { id: true },
    });
    return existing !== null;
  }
}
