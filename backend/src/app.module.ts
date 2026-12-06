import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AuditInterceptor } from './common/audit/audit.interceptor.js';
import { AuditModule } from './common/audit/audit.service.js';
import { envSchema } from './common/config/env.js';
import { FilesModule } from './common/files/files.service.js';
import { MailModule } from './common/mail/mail.service.js';
import { PrismaModule } from './common/prisma/prisma.module.js';
import { PrismaExceptionFilter } from './common/prisma/prisma-exception.filter.js';
import { ActsModule } from './modules/acts/acts.module.js';
import { AuditModuleRead } from './modules/audit/audit.module.read.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DirectoryModule } from './modules/directory/directory.module.js';
import { ExportModule } from './modules/export/export.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ImportsModule } from './modules/imports/imports.module.js';
import { JournalModule } from './modules/journal/journal.module.js';
import { MergeModule } from './modules/merge/merge.module.js';
import { QualityModule } from './modules/quality/quality.module.js';
import { ReferenceModule } from './modules/reference/reference.module.js';
import { SuggestModule } from './modules/suggest/suggest.module.js';
import { UsersModule } from './modules/users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    PrismaModule,
    FilesModule,
    MailModule,
    AuditModule,
    AuthModule,
    HealthModule,
    ImportsModule,
    ActsModule,
    JournalModule,
    MergeModule,
    DirectoryModule,
    ExportModule,
    QualityModule,
    ReferenceModule,
    SuggestModule,
    UsersModule,
    AuditModuleRead,
  ],
  providers: [
    { provide: APP_FILTER, useClass: PrismaExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
