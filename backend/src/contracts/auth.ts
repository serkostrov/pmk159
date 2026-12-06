import { z } from 'zod';
import { emailSchema } from './common.js';

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Введите пароль').max(200),
});
export type LoginInput = z.input<typeof loginSchema>;

export const ROLES = ['admin', 'user'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Администратор',
  user: 'Пользователь',
};

/** Текущий пользователь — ответ `GET /auth/me` и `POST /auth/login`. */
export type SessionUser = {
  id: string;
  /** Почта — она же логин */
  email: string;
  fullName: string;
  role: Role;
  /** Пароль задан администратором: при первом входе система требует его сменить */
  mustChangePassword: boolean;
};

/** Профиль: смена ФИО. */
export const profileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Минимум 2 символа').max(200, 'Не больше 200 символов'),
});
export type ProfileUpdate = z.output<typeof profileUpdateSchema>;

/** Смена почты: нужен текущий пароль. */
export const emailChangeSchema = z.object({
  email: emailSchema,
  current: z.string().min(1, 'Введите текущий пароль').max(200),
});
export type EmailChange = z.output<typeof emailChangeSchema>;

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, 'Введите текущий пароль').max(200),
    next: z.string().min(8, 'Минимум 8 символов').max(200),
  })
  .refine((v) => v.current !== v.next, {
    message: 'Новый пароль совпадает с текущим',
    path: ['next'],
  });
export type PasswordChange = z.infer<typeof passwordChangeSchema>;

/** «Забыли пароль?»: письмо со ссылкой уходит, только если почта есть в системе. */
export const passwordForgotSchema = z.object({ email: emailSchema });
export type PasswordForgot = z.input<typeof passwordForgotSchema>;

/** Новый пароль по ссылке из письма. */
export const passwordResetSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(8, 'Минимум 8 символов').max(200),
});
export type PasswordReset = z.output<typeof passwordResetSchema>;

/** Сколько живёт ссылка из письма. */
export const PASSWORD_RESET_TTL_MINUTES = 60;
