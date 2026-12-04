import type { UserCreate, UserDto, UserUpdate } from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const usersKey = ['users'] as const;

/** Весь список пользователей — для выпадающих списков (только активные). */
export function useUsers() {
  return useQuery({
    queryKey: usersKey,
    queryFn: () => http<UserDto[]>('/users'),
  });
}

/** Страница пользователей с поиском, фильтрами и сортировкой. */
export function useUsersPage(query: PagedParams) {
  return usePagedQuery<UserDto>(usersKey, '/users/page', query);
}

export function useCreateUser() {
  return useMutation({
    mutationFn: (body: UserCreate) => http<UserDto>('/users', { method: 'POST', body }),
  });
}

export function useUpdateUser() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UserUpdate }) =>
      http<UserDto>(`/users/${id}`, { method: 'PATCH', body }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      http<void>(`/users/${id}/password`, { method: 'POST', body: { password } }),
  });
}

export function useDeleteUser() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/users/${id}`, { method: 'DELETE' }),
  });
}

export function useRestoreUser() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/users/${id}/restore`, { method: 'POST' }),
  });
}
