import type { ActDto, ActsOverview } from '@contracts';
import { materialsText } from '@core';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  ActStatusBadge,
  useActs,
  useActsOverview,
  useLinkMaterial,
  useRecreateActs,
} from '@/entities/act';
import { errorMessage } from '@/shared/api/http';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/shared/ui/alert-dialog';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Pencil, RotateCw, TriangleAlertIcon } from '@/shared/ui/icons';
import { ListSkeleton } from '@/shared/ui/skeletons';

type Props = {
  importId: string;
  /** Клик по акту — правка в боковой панели страницы */
  onAct: (act: ActDto) => void;
};

/** Акты импорта, собранные по правилам; каждое поле правится в редакторе. */
export function ActsList({ importId, onAct }: Props) {
  const acts = useActs(importId);
  const overview = useActsOverview(importId);
  const link = useLinkMaterial(importId);
  const recreate = useRecreateActs(importId);
  const [moving, setMoving] = useState<{ positionId: string; actId: string } | null>(null);

  if (acts.isPending) return <ListSkeleton rows={6} />;
  if (acts.isError) {
    return (
      <Card>
        <CardContent className="py-8 text-sm text-muted-foreground">
          Не удалось собрать акты по этому импорту.
        </CardContent>
      </Card>
    );
  }

  const rows = acts.data ?? [];
  const stats: ActsOverview | undefined = overview.data;

  const moveMaterial = (positionId: string, actId: string | null) => {
    link.mutate(
      { positionId, actId },
      {
        onSuccess: () => {
          setMoving(null);
          toast.success(actId ? 'Материал перепривязан' : 'Материал снят с акта');
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            {stats?.total ?? rows.length} актов: готово {stats?.ready ?? 0}, со схемой{' '}
            {stats?.needsScheme ?? 0}
          </span>
          {stats && stats.unlinkedMaterials.length > 0 && (
            <Badge variant="destructive">
              {stats.unlinkedMaterials.length} материалов без работы
            </Badge>
          )}
        </div>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline" disabled={recreate.isPending}>
              <RotateCw />
              Пересобрать акты
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Пересобрать акты по правилам?</AlertDialogTitle>
              <AlertDialogDescription>
                Ручные правки этого импорта (номера, тексты, перепривязка материалов) будут
                потеряны. Чего-то немедленно: если правок нет — ничего не изменится.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction
                variant="danger"
                onClick={() =>
                  recreate.mutate(undefined, {
                    onSuccess: () => toast.success('Акты пересобраны'),
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
              >
                Пересобрать
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <DataList
        rows={rows}
        rowKey={(act) => act.id}
        onRowClick={onAct}
        empty={<p className="text-sm text-muted-foreground">Актов нет — пересоберите их.</p>}
        columns={[
          {
            key: 'number',
            header: '№',
            mobile: 'aside',
            className: 'w-14',
            cell: (act) => <span className="font-medium">{act.number}</span>,
          },
          {
            key: 'works',
            header: 'п.1 — работы',
            mobile: 'title',
            cell: (act) => (
              <div className="min-w-0">
                <div className="whitespace-normal">{act.works}</div>
                <div className="text-xs text-muted-foreground">
                  {[act.section, act.subsection].filter(Boolean).join(' · ')}
                </div>
              </div>
            ),
          },
          {
            key: 'materials',
            header: 'п.3 — материалы',
            mobile: 'body',
            cell: (act) => (
              <div className="max-w-md text-xs whitespace-normal text-muted-foreground">
                {materialsText(act.materials)}
              </div>
            ),
          },
          {
            key: 'scheme',
            header: 'п.4',
            mobile: 'hidden',
            cell: (act) => (
              <span className="text-xs text-muted-foreground">{act.scheme ? 'Схема' : '—'}</span>
            ),
          },
          {
            key: 'subsequent',
            header: 'п.7',
            mobile: 'meta',
            cell: (act) => (
              <span className="text-xs whitespace-normal">{act.subsequent ?? '—'}</span>
            ),
          },
          {
            key: 'status',
            header: 'Статус',
            mobile: 'aside',
            cell: (act) => <ActStatusBadge status={act.status} />,
          },
          {
            key: 'edit',
            header: '',
            mobile: 'aside',
            // Вся строка открывает редактор; кнопку внутри строки не делаем — вложенная кнопка
            cell: () => <Pencil className="size-4 text-muted-foreground" aria-hidden />,
          },
        ]}
      />

      {stats && stats.unlinkedMaterials.length > 0 && (
        <Card className="border-destructive/40">
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <TriangleAlertIcon className="size-4 text-destructive" />
              Материалы без работы — в акты не попали
            </div>
            <p className="text-xs text-muted-foreground">
              В файле материал стоит до первой работы или вне подраздела. Перепривяжите его в списке
              позиций к нужному акту.
            </p>
            <ul className="space-y-1 text-xs">
              {stats.unlinkedMaterials.map((m) => (
                <li key={m.positionId} className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate">{m.name}</span>
                  <span className="text-muted-foreground">{m.reason}</span>
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => setMoving({ positionId: m.positionId, actId: '' })}
                  >
                    Привязать
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Выбор акта для перепривязки материала */}
      {moving && (
        <AlertDialog open onOpenChange={(open) => !open && setMoving(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>К какому акту привязать материал?</AlertDialogTitle>
              <AlertDialogDescription>
                Материал встанет в п.3 выбранного акта; «без акта» — убрать из всех.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="max-h-64 space-y-1 overflow-y-auto">
              {rows.map((act) => (
                <Button
                  key={act.id}
                  variant={moving.actId === act.id ? 'secondary' : 'ghost'}
                  className="h-auto w-full justify-start py-1.5 text-left text-xs whitespace-normal"
                  disabled={link.isPending}
                  onClick={() => moveMaterial(moving.positionId, act.id)}
                >
                  №{act.number} {act.works}
                </Button>
              ))}
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>Отмена</AlertDialogCancel>
              <AlertDialogAction
                variant="danger"
                onClick={() => moveMaterial(moving.positionId, null)}
              >
                Без акта
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
