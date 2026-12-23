import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { EventsModule } from './events/events.module';
import { DetectionModule } from './detection/detection.module';
import { AlertsModule } from './alerts/alerts.module';
import { IncidentsModule } from './incidents/incidents.module';
import { ApplicationsModule } from './applications/applications.module';
import { AuthModule } from './auth/auth.module';
import { OverviewModule } from './overview/overview.module';
import { AuditModule } from './audit/audit.module';
import { RulesModule } from './rules/rules.module';
import { AiModule } from './ai/ai.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuditModule,
    AuthModule,
    ApplicationsModule,
    EventsModule,
    DetectionModule,
    RulesModule,
    AlertsModule,
    IncidentsModule,
    OverviewModule,
    AiModule,
  ],
})
export class AppModule {}
