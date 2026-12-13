import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AlertsService } from './alerts.service';
import { UpdateAlertDto } from './dto/update-alert.dto';
import { CreateCommentDto } from './dto/create-comment.dto';

@Controller('alerts')
@UseGuards(JwtGuard, RolesGuard)
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  findAll(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('q') q?: string,
    @Query('severity') severity?: string,
    @Query('status') status?: string,
  ) {
    return this.alerts.findAll({ page, pageSize, q, severity, status });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.alerts.findOne(id);
  }

  // Analyst updates workflow status and/or the triage disposition. VIEWERs get
  // the dashboard read-only.
  @Patch(':id')
  @Roles('ADMIN', 'ANALYST')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateAlertDto,
    @Req() req: Request,
  ) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.alerts.update(id, dto, actorEmail);
  }

  // Analyst adds a comment; the author is taken from the JWT.
  @Post(':id/comments')
  @Roles('ADMIN', 'ANALYST')
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateCommentDto,
    @Req() req: Request,
  ) {
    const author = (req as any).user?.email ?? 'unknown';
    return this.alerts.addComment(id, author, dto.body);
  }
}
