import type { LoginInput, SessionUser } from '@contracts';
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
