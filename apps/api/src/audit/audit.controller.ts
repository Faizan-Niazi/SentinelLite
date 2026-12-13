import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtGuard } from '../auth/jwt.guard';
import { AuditService } from './audit.service';

@Controller('audit-logs')
@UseGuards(JwtGuard)
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  findAll(
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('q') q?: string,
  ) {
    return this.audit.findRecent({ limit, page, q });
  }
}
