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
import { ApplicationStatus } from '@prisma/client';
import type { Request } from 'express';
import { JwtGuard } from '../auth/jwt.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ApplicationsService } from './applications.service';
import { RegisterApplicationDto } from './dto/register-application.dto';
import { UpdateApplicationStatusDto } from './dto/update-application-status.dto';

@Controller('applications')
@UseGuards(JwtGuard, RolesGuard)
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Get()
  findAll() {
    return this.applications.findAll();
  }

  @Post()
  @Roles('ADMIN')
  register(@Body() dto: RegisterApplicationDto, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.applications.register(dto.name, dto.slug, actorEmail);
  }

  @Patch(':id/status')
  @Roles('ADMIN')
  setStatus(
    @Param('id') id: string,
    @Body() dto: UpdateApplicationStatusDto,
    @Req() req: Request,
  ) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.applications.setStatus(id, dto.status, actorEmail);
  }

  @Post(':id/rotate')
  @Roles('ADMIN')
  rotateKey(@Param('id') id: string, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.applications.rotateKey(id, actorEmail);
  }
}
