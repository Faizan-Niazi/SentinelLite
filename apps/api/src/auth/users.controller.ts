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
import { AuthService, JwtUserPayload } from './auth.service';
import { CreateUserDto, UpdateUserDto } from './dto/auth-security.dto';
import { JwtGuard } from './jwt.guard';
import { Roles } from './roles.decorator';
import { RolesGuard } from './roles.guard';

@Controller('users')
@UseGuards(JwtGuard, RolesGuard)
@Roles('ADMIN')
export class UsersController {
  constructor(private readonly auth: AuthService) {}

  @Get()
  list() {
    return this.auth.listAdminUsers();
  }

  @Post()
  create(@Body() dto: CreateUserDto, @Req() req: Request) {
    return this.auth.createAdminUser(
      (req as any).user as JwtUserPayload,
      dto.email,
      dto.password,
      dto.role,
    );
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: Request,
  ) {
    return this.auth.updateAdminUser(
      (req as any).user as JwtUserPayload,
      id,
      dto,
    );
  }

  @Post(':id/unlock')
  unlock(@Param('id') id: string, @Req() req: Request) {
    return this.auth.unlockAdminUser((req as any).user as JwtUserPayload, id);
  }

  @Post(':id/reset-mfa')
  resetMfa(@Param('id') id: string, @Req() req: Request) {
    return this.auth.resetAdminUserMfa((req as any).user as JwtUserPayload, id);
  }
}
