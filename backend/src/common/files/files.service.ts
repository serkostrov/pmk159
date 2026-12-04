import { randomUUID } from 'node:crypto';
import { access, constants, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Global, Injectable, Module, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

/**
 * Файлы на диске (сметы, шаблоны Word, PDF-сертификатов). Без S3: на общем сервере
 * студии мало памяти, а файлов немного. Ключ — `<раздел>/<uuid>`, имя для пользователя
 * хранится в БД. Папка входит в резервную копию (deploy/backup.sh).
 */
@Injectable()
export class FilesService implements OnModuleInit {
  private readonly root: string;

  constructor(config: ConfigService<Env, true>) {
    this.root = resolve(config.get('FILES_DIR'));
  }

  async onModuleInit() {
    await mkdir(this.root, { recursive: true });
  }

  async save(section: string, data: Buffer): Promise<string> {
    const key = `${section}/${randomUUID()}`;
    const path = this.path(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, data);
    return key;
  }

  read(key: string) {
    return readFile(this.path(key));
  }

  remove(key: string) {
    return rm(this.path(key), { force: true });
  }

  /** Для /health: папка доступна на запись. */
  ping() {
    return access(this.root, constants.W_OK);
  }

  /** Ключ из БД → путь. Защита от `..`: путь обязан остаться внутри корня. */
  private path(key: string) {
    const path = resolve(join(this.root, key));
    if (!path.startsWith(`${this.root}/`)) throw new Error(`Недопустимый ключ файла: ${key}`);
    return path;
  }
}

@Global()
@Module({ providers: [FilesService], exports: [FilesService] })
export class FilesModule {}
