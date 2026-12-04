import type {
  ImportQualityReport,
  QualityApply,
  QualityApplyResult,
  QualityDocumentDto,
  QualityDocumentInput,
} from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';
import { type PagedParams, usePagedQuery } from '@/shared/api/paged';

export const qualityKey = ['quality-documents'] as const;

export function useQualityDocuments() {
  return useQuery({
    queryKey: qualityKey,
    queryFn: () => http<QualityDocumentDto[]>('/quality-documents'),
  });
}

export function useCreateQualityDocument() {
  return useMutation({
    mutationFn: (body: QualityDocumentInput) =>
      http<QualityDocumentDto>('/quality-documents', { method: 'POST', body }),
  });
}

export function useUpdateQualityDocument() {
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: QualityDocumentInput }) =>
      http<QualityDocumentDto>(`/quality-documents/${id}`, { method: 'PATCH', body }),
  });
}

export function useDeleteQualityDocument() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/quality-documents/${id}`, { method: 'DELETE' }),
  });
}

export function useAttachQualityPdf() {
  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => {
      const form = new FormData();
      form.set('file', file);
      return http<QualityDocumentDto>(`/quality-documents/${id}/pdf`, {
        method: 'POST',
        body: form,
      });
    },
  });
}

export function useImportQuality(importId: string) {
  return useQuery({
    queryKey: ['imports', importId, 'quality'],
    queryFn: () => http<ImportQualityReport>(`/imports/${importId}/quality`),
    enabled: Boolean(importId),
  });
}

export function useApplyQuality(importId: string) {
  return useMutation({
    mutationFn: (body: QualityApply) =>
      http<QualityApplyResult>(`/imports/${importId}/quality/apply`, { method: 'POST', body }),
  });
}

/** Страница списка с поиском, сортировкой и фильтрами (параметры — из useListParams). */
export function useQualityDocumentsPage(query: PagedParams) {
  return usePagedQuery<QualityDocumentDto>(qualityKey, '/quality-documents/page', query);
}
