import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { Audit } from '../../common/audit/audit.decorators.js';
import { AdminOnly, CurrentUser } from '../../common/auth/decorators.js';
import {
  type Page,
  type SessionUser,
  type UserDto,
  userCreateSchema,
  userIdSchema,
  userListQuerySchema,
  userPasswordResetSchema,
  userUpdateSchema,
} from '../../contracts/index.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(): Promise<UserDto[]> {
    return this.users.list();
  }

  @Get('page')
  page(
    @Query({ schema: userListQuerySchema }) query: z.output<typeof userListQuerySchema>,
  ): Promise<Page<UserDto>> {
    return this.users.page(query);
  }

  @AdminOnly()
  @Audit('user.create')
  @Post()
  create(
    @Body({ schema: userCreateSchema }) body: z.output<typeof userCreateSchema>,
  ): Promise<UserDto> {
    return this.users.create(body);
  }

  @AdminOnly()
  @Audit('user.update')
  @Patch(':id')
  async update(
    @Param('id', { schema: userIdSchema }) id: string,
    @Body({ schema: userUpdateSchema }) body: z.output<typeof userUpdateSchema>,
  ): Promise<UserDto> {
    return this.users.update(id, body);
  }

  @AdminOnly()
  @Audit('user.password_reset')
  @Post(':id/password')
  @HttpCode(204)
  async resetPassword(
    @Param('id', { schema: userIdSchema }) id: string,
    @Body({ schema: userPasswordResetSchema }) body: z.output<typeof userPasswordResetSchema>,
  ) {
    await this.users.resetPassword(id, body.password);
  }

  @AdminOnly()
  @Audit('user.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', { schema: userIdSchema }) id: string,
    @CurrentUser() actor: SessionUser,
  ) {
    await this.users.remove(id, actor);
  }

  @AdminOnly()
  @Audit('user.restore')
  @Post(':id/restore')
  @HttpCode(204)
  async restore(@Param('id', { schema: userIdSchema }) id: string) {
    await this.users.restore(id);
  }
}
