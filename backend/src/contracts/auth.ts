import { z } from 'zod';
import { emailSchema } from './common.js';

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Введите пароль').max(200),
});
export type LoginInput = z.input<typeof loginSchema>;

/** Текущий пользователь — ответ `GET /auth/me` и `POST /auth/login`. Ролей нет (ТЗ). */
export type SessionUser = {
  id: string;
  /** Почта — она же логин */
  email: string;
  fullName: string;
};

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
