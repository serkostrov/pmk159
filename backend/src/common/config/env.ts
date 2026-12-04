import { z } from 'zod';

const bool = (fallback: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(fallback)
    .transform((v) => v === 'true');

export const envSchema = z.object({
  API_PORT: z.coerce.number().default(3001),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5175'),
  /** На сервере за HTTPS — true */
  COOKIE_SECURE: bool('false'),
  /** Описание API на /api/docs. На сервере выключено: незачем показывать устройство API */
  SWAGGER: bool('true'),
  /** Часовой пояс заказчика (Татарстан — Москва): от него считаются даты актов */
  APP_TIMEZONE: z.string().default('Europe/Moscow'),
  DATABASE_URL: z.string().url(),
  /** Папка для файлов (сметы, шаблоны, PDF-сертификатов). На сервере — том Docker */
  FILES_DIR: z.string().default('./data/files'),
});

export type Env = z.infer<typeof envSchema>;
