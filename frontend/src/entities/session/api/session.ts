import type { LoginInput, PasswordForgot, PasswordReset, SessionUser } from '@contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { ApiError, http } from '@/shared/api/http';

export const sessionKey = ['session'] as const;

/** Текущий пользователь; null — не вошёл. */
export function useSession() {
  return useQuery({
    queryKey: sessionKey,
    queryFn: async () => {
      try {
        return await http<SessionUser>('/auth/me');
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });
}

/** Пользователь внутри защищённой части приложения — там он всегда есть. */
export function useCurrentUser(): SessionUser {
  const { data } = useSession();
  // При выходе сессия обнуляется раньше, чем RequireAuth уводит на вход, и каркас успевает
  // перерисоваться: на этот кадр отдаём последнего известного пользователя, а не падаем
  const last = useRef(data);
  if (data) last.current = data;
  if (!last.current) throw new Error('useCurrentUser вне RequireAuth');
  return last.current;
}

/** Пользователь — администратор. Кнопки, недоступные роли, не показываем. */
export function useIsAdmin(): boolean {
  const user = useCurrentUser();
  return user.role === 'admin';
}

/** Код ошибки, когда обязательна смена пароля (403 от AuthGuard). */
export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';

/** Ответ 403 с кодом смены пароля? */
export function isPasswordChangeRequired(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 403 &&
    (error.body as { code?: string } | undefined)?.code === PASSWORD_CHANGE_REQUIRED
  );
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: LoginInput) => http<SessionUser>('/auth/login', { method: 'POST', body }),
    onSuccess: (user) => {
      qc.clear();
      qc.setQueryData(sessionKey, user);
    },
  });
}

/** «Забыли пароль?»: письмо со ссылкой. Ответ одинаковый, есть такая почта или нет. */
export function useForgotPassword() {
  return useMutation({
    mutationFn: (body: PasswordForgot) =>
      http<void>('/auth/password/forgot', { method: 'POST', body }),
  });
}

/** Новый пароль по ссылке из письма. */
export function useResetPassword() {
  return useMutation({
    mutationFn: (body: PasswordReset) =>
      http<void>('/auth/password/reset', { method: 'POST', body }),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => http<void>('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      // Сначала обнуляем сессию — RequireAuth уведёт на вход. qc.clear() здесь нельзя: он удаляет
      // и запрос сессии, подписчики остаются на старом объекте и выхода не замечают
      qc.setQueryData(sessionKey, null);
      qc.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] });
    },
  });
}

/** Профиль: смена ФИО. Возвращает обновлённого пользователя. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { fullName: string }) =>
      http<SessionUser>('/auth/me', { method: 'PATCH', body }),
    onSuccess: (user) => qc.setQueryData(sessionKey, user),
  });
}

/** Смена пароля. Остальные устройства выходят. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { current: string; next: string }) =>
      http<void>('/auth/password', { method: 'POST', body }),
  });
}

/** Смена почты. Нужен текущий пароль. */
export function useChangeEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email: string; current: string }) =>
      http<void>('/auth/email', { method: 'POST', body }),
    // Общая инвалидация после мутаций сессию не трогает — обновляем почту в меню сами
    onSuccess: () => qc.invalidateQueries({ queryKey: sessionKey }),
  });
}

/** Выйти на всех остальных устройствах. */
export function useLogoutOthers() {
  return useMutation({
    mutationFn: () => http<void>('/auth/logout-others', { method: 'POST' }),
  });
}
