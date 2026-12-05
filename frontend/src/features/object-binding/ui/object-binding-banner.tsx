import type { ImportDetails } from '@contracts';
import { suggestObject } from '@core';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useSetImportObject } from '@/entities/import';
import { useObjects } from '@/entities/object';
import { errorMessage } from '@/shared/api/http';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { FileWarning, Plus } from '@/shared/ui/icons';
import { SimpleSelect } from '@/shared/ui/simple-select';

/**
 * КС-2 не привязан к объекту — шапка акта, участники, подписи и дата договора пустые.
 * Предупреждаем заметно и даём привязать здесь же; объект подсказываем по шапке КС-2.
 * Импорт уже привязан — ничего не показываем.
 */
export function ObjectBindingBanner({ detail }: { detail: ImportDetails }) {
  const objects = useObjects();
  const bind = useSetImportObject();
  const list = objects.data ?? [];
  const suggested = suggestObject([detail.meta.object, detail.fileName], list);
  const [chosen, setChosen] = useState<string | null>(null);
  if (detail.objectId) return null;

  const apply = (objectId: string) =>
    bind.mutate(
      { id: detail.id, objectId },
      {
        onSuccess: () => toast.success('КС-2 привязан к объекту — шапка актов заполнена'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );

  return (
    <Card className="border-warning/50 bg-warning-soft/40">
      <CardContent className="flex flex-wrap items-center gap-3 py-3 text-sm">
        <FileWarning className="size-5 shrink-0 text-warning" />
        <div className="min-w-0 flex-1 basis-64">
          <div className="font-medium">КС-2 не привязан к объекту</div>
          <div className="text-muted-foreground">
            Шапка акта, участники, подписи и дата договора берутся из карточки объекта — пока они
            пустые.
            {detail.meta.object && (
              <>
                {' '}
                В КС-2 указано: «{detail.meta.object.slice(0, 120)}
                {detail.meta.object.length > 120 ? '…' : ''}».
              </>
            )}
          </div>
        </div>
        {suggested ? (
          <Button size="sm" onClick={() => apply(suggested.id)} disabled={bind.isPending}>
            Привязать к «{suggested.name}»
          </Button>
        ) : null}
        {list.length > 0 ? (
          <div className="flex min-w-0 items-center gap-2">
            <SimpleSelect
              value={chosen}
              onChange={setChosen}
              options={list.map((object) => ({ value: object.id, label: object.name }))}
              placeholder={suggested ? 'Другой объект' : 'Выберите объект'}
              aria-label="Объект для привязки"
              className="w-64 max-w-full"
            />
            <Button
              size="sm"
              variant="outline"
              disabled={!chosen || bind.isPending}
              onClick={() => chosen && apply(chosen)}
            >
              Привязать
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" asChild>
            <Link to="/objects">
              <Plus />
              Завести объект
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
