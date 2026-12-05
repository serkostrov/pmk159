import { useMutation } from '@tanstack/react-query';
import { fetchActPreview, useActMarks } from '@/entities/act';
import { printDocxBlobs } from '../lib/paginate';

/** Сколько актов собираем на сервере одновременно. */
const PARALLEL = 4;

/**
 * Групповая печать: сохранённые акты (без отметки «выгружен») одним заданием печати,
 * каждый с новой страницы. После закрытия диалога печати акты отмечаются напечатанными.
 */
export function usePrintActs(importId: string) {
  const marks = useActMarks(importId);
  return useMutation({
    mutationFn: async ({ actIds, title }: { actIds: string[]; title: string }) => {
      const blobs: Blob[] = new Array(actIds.length);
      let next = 0;
      const worker = async () => {
        while (next < actIds.length) {
          const index = next++;
          blobs[index] = (await fetchActPreview(importId, actIds[index])).blob;
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, actIds.length) }, worker));
      await printDocxBlobs(blobs, title);
      await marks.mutateAsync({ actIds, printed: true });
    },
  });
}
