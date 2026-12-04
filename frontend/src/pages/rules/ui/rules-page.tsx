import type { PlaceRuleDto, SpRuleDto, WorkLinkDto } from '@contracts';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import {
  useDeletePlaceRule,
  useDeleteSpRule,
  useDeleteWorkLink,
  usePlaceRules,
  useSavePlaceRule,
  useSaveSpRule,
  useSaveWorkLink,
  useSpRules,
  useWorkLinks,
} from '@/entities/rules';
import { errorMessage } from '@/shared/api/http';
import { filterByQuery } from '@/shared/lib/search';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Trash2 } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { SearchInput } from '@/shared/ui/list-toolbar';
import { Pager } from '@/shared/ui/pager';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Textarea } from '@/shared/ui/textarea';

type DeleteProps = { title: string; onConfirm: () => void; disabled?: boolean };

function DeleteButton({ title, onConfirm, disabled }: DeleteProps) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" title="Удалить" disabled={disabled}>
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            Правило удалится для всех актов, которые пересоберутся после этого. Уже собранные акты
            не изменятся до «Пересобрать акты».
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Отмена</AlertDialogCancel>
          <AlertDialogAction variant="danger" onClick={onConfirm}>
            Удалить
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Правила актов: связи работ, места в родительном падеже и СП по сборникам. */
export function RulesPage() {
  const links = useWorkLinks();
  const places = usePlaceRules();
  const sp = useSpRules();
  const saveLink = useSaveWorkLink();
  const deleteLink = useDeleteWorkLink();
  const savePlace = useSavePlaceRule();
  const deletePlace = useDeletePlaceRule();
  const saveSp = useSaveSpRule();
  const deleteSp = useDeleteSpRule();

  const [link, setLink] = useState<{
    field: 'name' | 'code';
    from: string;
    to: string;
  }>({ field: 'name', from: '', to: '' });
  const [place, setPlace] = useState<{ source: string; place: string }>({ source: '', place: '' });
  const [rule, setRule] = useState<{ prefix: string; standards: string }>({
    prefix: '',
    standards: '',
  });

  const fail = (error: unknown) => toast.error(errorMessage(error));

  const addLink = () => {
    saveLink.mutate(link, {
      onSuccess: () => {
        setLink((l) => ({ ...l, from: '', to: '' }));
        toast.success('Связь работ сохранена');
      },
      onError: fail,
    });
  };

  const addPlace = () => {
    savePlace.mutate(place, {
      onSuccess: () => {
        setPlace({ source: '', place: '' });
        toast.success('Место сохранено');
      },
      onError: fail,
    });
  };

  const addSp = () => {
    saveSp.mutate(rule, {
      onSuccess: () => {
        setRule({ prefix: '', standards: '' });
        toast.success('Правило СП сохранено');
      },
      onError: fail,
    });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Правила актов</h1>
        <p className="text-sm text-muted-foreground">
          По этим правилам собираются акты. После правки нажмите «Пересобрать акты» в карточке
          импорта.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">п.7 — связи работ</CardTitle>
          <CardDescription>
            «Разрешается производство последующих работ» заполняется только для связанных работ. Нет
            связи — пункт пустой; «Очистка от строительного мусора» сама не подставляется.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[150px_1fr_1fr_auto]">
            <SimpleSelect
              value={link.field}
              onChange={(v) => setLink((l) => ({ ...l, field: (v as 'name' | 'code') ?? 'name' }))}
              options={[
                { value: 'name', label: 'По наименованию' },
                { value: 'code', label: 'По шифру' },
              ]}
              aria-label="По чему искать работу"
            />
            <Input
              placeholder={link.field === 'name' ? 'Работа: наименование' : 'Работа: 09-08-001-01'}
              value={link.from}
              onChange={(e) => setLink((l) => ({ ...l, from: e.target.value }))}
            />
            <Input
              placeholder="Последующая работа"
              value={link.to}
              onChange={(e) => setLink((l) => ({ ...l, to: e.target.value }))}
            />
            <Button
              onClick={addLink}
              disabled={!link.from.trim() || !link.to.trim() || saveLink.isPending}
            >
              Добавить
            </Button>
          </div>
          <RuleList
            rows={links.data ?? []}
            keyOf={(r: WorkLinkDto) => r.id}
            searchOf={(r: WorkLinkDto) => [r.from, r.to, r.note]}
            render={(r: WorkLinkDto) => (
              <>
                <Badge variant="outline">{r.field === 'code' ? 'шифр' : 'название'}</Badge>
                <span className="min-w-0 flex-1 truncate">{r.from}</span>
                <span className="text-muted-foreground">→</span>
                <span className="min-w-0 flex-1 truncate">{r.to}</span>
                <DeleteButton
                  title="Удалить связь?"
                  onConfirm={() =>
                    deleteLink.mutate(r.id, { onSuccess: () => toast.success('Связь удалена') })
                  }
                />
              </>
            )}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">п.1 — места в родительном падеже</CardTitle>
          <CardDescription>
            Подраздел из КС-2 → как писать место в акте: «Входные группы» → «входной группы».
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input
              placeholder="Подраздел из файла"
              value={place.source}
              onChange={(e) => setPlace((p) => ({ ...p, source: e.target.value }))}
            />
            <Input
              placeholder="Как писать в акте"
              value={place.place}
              onChange={(e) => setPlace((p) => ({ ...p, place: e.target.value }))}
            />
            <Button
              onClick={addPlace}
              disabled={!place.source.trim() || !place.place.trim() || savePlace.isPending}
            >
              Сохранить
            </Button>
          </div>
          <RuleList
            rows={places.data ?? []}
            keyOf={(r: PlaceRuleDto) => r.id}
            searchOf={(r: PlaceRuleDto) => [r.source, r.place]}
            render={(r: PlaceRuleDto) => (
              <>
                <span className="min-w-0 flex-1 truncate">{r.source}</span>
                <span className="text-muted-foreground">→</span>
                <span className="min-w-0 flex-1 truncate">{r.place}</span>
                <DeleteButton
                  title="Удалить правило места?"
                  onConfirm={() =>
                    deletePlace.mutate(r.id, { onSuccess: () => toast.success('Правило удалено') })
                  }
                />
              </>
            )}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">п.6 — СП по сборнику ГЭСН</CardTitle>
          <CardDescription>
            Сборник определяется по шифру: ГЭСН09-… → 09, ГЭСНр68-… → 68. Без правила остаётся
            только базовый документ по охране труда.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[90px_1fr_auto]">
            <Input
              placeholder="09"
              maxLength={2}
              inputMode="numeric"
              value={rule.prefix}
              onChange={(e) =>
                setRule((r) => ({ ...r, prefix: e.target.value.replace(/\D/g, '') }))
              }
            />
            <Textarea
              className="min-h-8"
              placeholder="СП 12-135-2003 «Безопасность труда в строительстве», СП 70.13330.2012 «Несущие и ограждающие конструкции»"
              value={rule.standards}
              onChange={(e) => setRule((r) => ({ ...r, standards: e.target.value }))}
            />
            <Button
              onClick={addSp}
              disabled={rule.prefix.length !== 2 || !rule.standards.trim() || saveSp.isPending}
            >
              Сохранить
            </Button>
          </div>
          <RuleList
            rows={sp.data ?? []}
            keyOf={(r: SpRuleDto) => r.id}
            searchOf={(r: SpRuleDto) => [r.prefix, r.standards]}
            render={(r: SpRuleDto) => (
              <>
                <Badge variant="secondary">{r.prefix}</Badge>
                <span className="min-w-0 flex-1 text-xs whitespace-normal">{r.standards}</span>
                <DeleteButton
                  title="Удалить правило СП?"
                  onConfirm={() =>
                    deleteSp.mutate(r.id, { onSuccess: () => toast.success('Правило удалено') })
                  }
                />
              </>
            )}
          />
          <p className="text-xs text-muted-foreground">
            Встроенные правила работают, пока для сборника нет своего. Своё правило заменяет
            встроенное.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

/** Список правил: поиск, когда правил больше пяти, и пагинация под списком. */
function RuleList<T>({
  rows,
  keyOf,
  searchOf,
  render,
}: {
  rows: T[];
  keyOf: (row: T) => string;
  searchOf: (row: T) => (string | null | undefined)[];
  render: (row: T) => ReactNode;
}) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  if (!rows.length) return <p className="text-sm text-muted-foreground">Правил пока нет.</p>;
  const shown = filterByQuery(rows, q, searchOf);
  const pages = Math.max(1, Math.ceil(shown.length / pageSize));
  const current = Math.min(page, pages);
  return (
    <div className="space-y-2">
      {rows.length > 5 && (
        <SearchInput
          value={q}
          onChange={(value) => {
            setQ(value);
            setPage(1);
          }}
          placeholder="Поиск по правилам"
          className="sm:w-80"
        />
      )}
      {shown.length ? (
        <ul className="divide-y rounded-xl border">
          {shown.slice((current - 1) * pageSize, current * pageSize).map((row) => (
            <li key={keyOf(row)} className="flex items-center gap-2 px-3 py-2 text-xs">
              {render(row)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-sm text-muted-foreground">Ничего не найдено</p>
      )}
      <Pager
        page={current}
        pageSize={pageSize}
        total={shown.length}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        className="pt-1"
      />
    </div>
  );
}
