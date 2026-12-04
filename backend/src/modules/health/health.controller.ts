import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/auth/decorators.js';
import { FilesService } from '../../common/files/files.service.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  @Public()
  @Get()
  async check() {
    const [db, storage] = await Promise.allSettled([
      this.prisma.$queryRaw`SELECT 1`,
      this.files.ping(),
    ]);
    const result = { db: db.status === 'fulfilled', storage: storage.status === 'fulfilled' };
    if (!result.db || !result.storage) throw new ServiceUnavailableException(result);
    return { status: 'ok', ...result };
  }
}
