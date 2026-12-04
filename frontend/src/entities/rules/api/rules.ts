import type {
  PlaceRuleDto,
  PlaceRuleSave,
  SpRuleDto,
  SpRuleSave,
  WorkLinkDto,
  WorkLinkSave,
} from '@contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { http } from '@/shared/api/http';

export const linksKey = ['work-links'] as const;
export const placesKey = ['place-rules'] as const;
export const spRulesKey = ['sp-rules'] as const;

export function useWorkLinks() {
  return useQuery({ queryKey: linksKey, queryFn: () => http<WorkLinkDto[]>('/work-links') });
}

export function useSaveWorkLink() {
  return useMutation({
    mutationFn: (body: WorkLinkSave) => http<WorkLinkDto>('/work-links', { method: 'POST', body }),
  });
}

export function useDeleteWorkLink() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/work-links/${id}`, { method: 'DELETE' }),
  });
}

export function usePlaceRules() {
  return useQuery({ queryKey: placesKey, queryFn: () => http<PlaceRuleDto[]>('/place-rules') });
}

export function useSavePlaceRule() {
  return useMutation({
    mutationFn: (body: PlaceRuleSave) =>
      http<PlaceRuleDto>('/place-rules', { method: 'POST', body }),
  });
}

export function useDeletePlaceRule() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/place-rules/${id}`, { method: 'DELETE' }),
  });
}

export function useSpRules() {
  return useQuery({ queryKey: spRulesKey, queryFn: () => http<SpRuleDto[]>('/sp-rules') });
}

export function useSaveSpRule() {
  return useMutation({
    mutationFn: (body: SpRuleSave) => http<SpRuleDto>('/sp-rules', { method: 'POST', body }),
  });
}

export function useDeleteSpRule() {
  return useMutation({
    mutationFn: (id: string) => http<void>(`/sp-rules/${id}`, { method: 'DELETE' }),
  });
}
