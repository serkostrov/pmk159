import type { TemplateDto, TemplateUploadResult } from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export const templatesKey = ['templates'] as const;

export function useTemplates() {
  return useQuery({
    queryKey: templatesKey,
    queryFn: () => http<TemplateDto[]>('/templates'),
  });
}

export function useUploadTemplate() {
  return useMutation({
    mutationFn: ({ file, name }: { file: File; name?: string }) => {
      const form = new FormData();
      form.set('file', file);
      if (name?.trim()) form.set('name', name.trim());
      return http<TemplateUploadResult>('/templates', { method: 'POST', body: form });
    },
  });
}

export function useSetDefaultTemplate() {
  return useMutation({
    mutationFn: (id: string) => http<TemplateDto>(`/templates/${id}/default`, { method: 'PATCH' }),
  });
}

export function useDeleteTemplate() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/templates/${id}`, { method: 'DELETE' }),
  });
}
