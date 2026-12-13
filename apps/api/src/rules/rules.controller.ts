import {
  Body,
  Controller,
  Delete,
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
import { CreateRuleDto } from './dto/create-rule.dto';
import { UpdateRuleDto } from './dto/update-rule.dto';
import { RulesService } from './rules.service';

@Controller('rules')
@UseGuards(JwtGuard, RolesGuard)
export class RulesController {
  constructor(private readonly rules: RulesService) {}

  @Get()
  findAll() {
    return this.rules.findAll();
  }

  @Post()
  @Roles('ADMIN')
  create(@Body() dto: CreateRuleDto, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.rules.create(dto, actorEmail);
  }

  @Patch(':id')
  @Roles('ADMIN')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateRuleDto,
    @Req() req: Request,
  ) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.rules.update(id, dto, actorEmail);
  }

  @Delete(':id')
  @Roles('ADMIN')
  remove(@Param('id') id: string, @Req() req: Request) {
    const actorEmail = (req as any).user?.email ?? 'unknown';
    return this.rules.remove(id, actorEmail);
  }
}
