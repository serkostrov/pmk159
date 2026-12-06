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
  /** Токен DaData для подсказок организаций и адресов. Пусто — подсказок нет, остальное работает */
  DADATA_TOKEN: z.string().trim().default(''),
  /** Сколько ждать ответа DaData, мс: дольше — считаем сервис недоступным */
  DADATA_TIMEOUT_MS: z.coerce.number().int().min(500).max(15_000).default(3000),
  /** Почта для «Забыли пароль?». Пусто — письма не уходят (в разработке текст пишется в лог) */
  SMTP_HOST: z.string().trim().default(''),
  SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(465),
  /** 465 — SSL сразу (true), 587 и 25 — STARTTLS (false) */
  SMTP_SECURE: bool('true'),
  SMTP_USER: z.string().trim().default(''),
  SMTP_PASS: z.string().default(''),
  /** Отправитель: «АИД <no-reply@домен>» — домен должен совпадать с SMTP-ящиком */
  MAIL_FROM: z.string().trim().default('АИД <no-reply@localhost>'),
});

export type Env = z.infer<typeof envSchema>;
