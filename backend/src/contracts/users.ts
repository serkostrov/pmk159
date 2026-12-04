/**
 * Пользователи: администратор создаёт, правит, выдаёт пароль, удаляет и восстанавливает.
 * Роль «пользователь» видит список, но не правит.
 */
import { z } from 'zod';
import { ROLES, type Role } from './auth.js';
import { emailSchema, idSchema } from './common.js';
import { listQuery } from './list.js';

/** Строка списка пользователей. */
export type UserDto = {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  deletedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
};

/** Создание: пароль задаёт администратор. */
export const userCreateSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, 'Минимум 2 символа').max(200, 'Не больше 200 символов'),
  role: z.enum(ROLES),
  password: z.string().min(8, 'Минимум 8 символов').max(200),
});
export type UserCreate = z.output<typeof userCreateSchema>;

/** Правка: роль, ФИО, почта. */
export const userUpdateSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, 'Минимум 2 символа').max(200, 'Не больше 200 символов'),
  role: z.enum(ROLES),
});
export type UserUpdate = z.output<typeof userUpdateSchema>;

/** Новый пароль от администратора. */
export const userPasswordResetSchema = z.object({
  password: z.string().min(8, 'Минимум 8 символов').max(200),
});
export type UserPasswordReset = z.output<typeof userPasswordResetSchema>;

export const USER_SORTS = ['fullName', 'email', 'role', 'lastLoginAt', 'createdAt'] as const;

export const USER_STATES = ['active', 'deleted'] as const;
export type UserState = (typeof USER_STATES)[number];

export const userListQuerySchema = listQuery(USER_SORTS).extend({
  role: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.enum(ROLES).optional()),
  state: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.enum(USER_STATES).optional(),
  ),
});
export type UserListQuery = z.output<typeof userListQuerySchema>;

/** Параметр пути с id пользователя. */
export const userIdSchema = idSchema;
