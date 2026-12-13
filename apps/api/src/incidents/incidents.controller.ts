import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtGuard } from '../auth/jwt.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateIncidentCommentDto } from './dto/create-incident-comment.dto';
import { CreateIncidentDto } from './dto/create-incident.dto';
import { UpdateIncidentDto } from './dto/update-incident.dto';
import { IncidentsService } from './incidents.service';

@Controller('incidents')
@UseGuards(JwtGuard, RolesGuard)
export class IncidentsController {
  constructor(private readonly incidents: IncidentsService) {}

  @Get()
  findAll() {
    return this.incidents.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.incidents.findOne(id);
  }

  @Post()
  @Roles('ADMIN', 'ANALYST')
  create(@Body() dto: CreateIncidentDto, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.incidents.create(dto, actorEmail);
  }

  @Patch(':id')
  @Roles('ADMIN', 'ANALYST')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateIncidentDto,
    @Req() req: Request,
  ) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.incidents.update(id, dto, actorEmail);
  }

  @Post(':id/comments')
  @Roles('ADMIN', 'ANALYST')
  addComment(
    @Param('id') id: string,
    @Body() dto: CreateIncidentCommentDto,
    @Req() req: Request,
  ) {
    const author = (req as any).user?.email ?? 'unknown';
    return this.incidents.addComment(id, author, dto.body);
  }
}
