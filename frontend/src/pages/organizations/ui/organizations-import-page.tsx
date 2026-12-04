import type { OrganizationImportRow } from '@contracts';
import {
  cellText,
  columnLetter,
  type Grid,
  innError,
  ogrnError,
  pickSheet,
  readWorkbook,
  type Workbook,
} from '@core';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useImportOrganizations } from '@/entities/organization';
import { FileDropzone } from '@/features/import-file';
import { errorMessage } from '@/shared/api/http';
import { filterByQuery } from '@/shared/lib/search';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Field, FieldLabel } from '@/shared/ui/field';
import { ArrowLeft, CheckCircle2, Upload } from '@/shared/ui/icons';
import { ListToolbar } from '@/shared/ui/list-toolbar';
import { NumberInput } from '@/shared/ui/number-input';
import { SimpleSelect } from '@/shared/ui/simple-select';

type Role = 'name' | 'inn' | 'ogrn' | 'address' | 'sro' | 'phone';
type Mapping = Partial<Record<Role, number>>;

const ROLES: { role: Role; label: string; required?: boolean; keys: string[] }[] = [
  {
    role: 'name',
    label: 'Наименование',
    required: true,
    keys: ['наимен', 'организац', 'подрядчик'],
  },
  { role: 'inn', label: 'ИНН', keys: ['инн'] },
  { role: 'ogrn', label: 'ОГРН', keys: ['огрн'] },
  { role: 'address', label: 'Адрес', keys: ['адрес', 'место нахожд'] },
  { role: 'sro', label: 'СРО', keys: ['сро'] },
  { role: 'phone', label: 'Телефон', keys: ['телефон', 'тел.', 'факс'] },
];

const norm = (value: string) => value.toLowerCase().replace(/ё/g, 'е').trim();

const detect = (grid: Grid): { headerRow: number; mapping: Mapping } => {
  for (let row = 0; row < Math.min(grid.rows.length, 40); row += 1) {
    const cells = grid.rows[row] ?? [];
    const found: Mapping = {};
    for (const { role, keys } of ROLES) {
      const column = cells.findIndex((cell) => {
        const text = norm(cellText(cell));
        return keys.some((key) => text.includes(key));
      });
      if (column >= 0) found[role] = column;
    }
    if (found.name !== undefined && Object.keys(found).length >= 2) {
      return { headerRow: row + 1, mapping: found };
    }
  }
  return { headerRow: 1, mapping: {} };
};

/** Импорт списка организаций: та же разметка колонок, что у смет, но свои роли. */
export function OrganizationsImportPage() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const importOrganizations = useImportOrganizations();
  const [loaded, setLoaded] = useState<{
    file: File;
    workbook: Workbook;
    sheetName: string;
  } | null>(null);
  const [headerRow, setHeaderRow] = useState(1);
  const [mapping, setMapping] = useState<Mapping>({});
  const [result, setResult] = useState<{
    created: number;
    updated: number;
    skipped: number;
    errors: { row: number; message: string }[];
  } | null>(null);

  const grid = useMemo(
    () => loaded?.workbook.sheets.find((sheet) => sheet.sheet === loaded.sheetName) ?? null,
    [loaded],
  );

  const openFile = async (file: File) => {
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast.error('Нужен файл Excel (.xlsx или .xls)');
      return;
    }
    try {
      const workbook = readWorkbook(new Uint8Array(await file.arrayBuffer()));
      const sheet = pickSheet(workbook);
      if (!sheet) throw new Error('В файле нет листов');
      const auto = detect(sheet);
      setLoaded({ file, workbook, sheetName: sheet.sheet });
      setHeaderRow(auto.headerRow);
      setMapping(auto.mapping);
      setResult(null);
    } catch {
      toast.error('Не удалось прочитать файл. Пересохраните его в Excel (.xlsx)');
    }
  };

  const changeSheet = (sheetName: string) => {
    if (!loaded) return;
    const next = loaded.workbook.sheets.find((sheet) => sheet.sheet === sheetName);
    if (!next) return;
    const auto = detect(next);
    setLoaded({ ...loaded, sheetName });
    setHeaderRow(auto.headerRow);
    setMapping(auto.mapping);
  };

  const columns = grid
    ? Array.from({ length: grid.width }, (_, column) => ({
        value: String(column),
        label: `${columnLetter(column)} — ${
          cellText(grid.rows[headerRow - 1]?.[column] ?? null).slice(0, 40) || 'пусто'
        }`,
      }))
    : [];

  const rows = useMemo<OrganizationImportRow[]>(() => {
    if (!grid || !mapping.name) return [];
    const body = grid.rows.slice(headerRow);
    return body
      .map((cells) => {
        const text = (role: Role) => {
          const column = mapping[role];
          return column === undefined ? '' : cellText(cells[column] ?? null).trim();
        };
        return {
          name: text('name'),
          kind: 'other' as const,
          inn: text('inn') || null,
          ogrn: text('ogrn') || null,
          address: text('address') || null,
          sro: text('sro') || null,
          phone: text('phone') || null,
        };
      })
      .filter((row) => row.name);
  }, [grid, headerRow, mapping]);

  const invalid = rows.filter(
    (row) => (row.inn && innError(row.inn)) || (row.ogrn && ogrnError(row.ogrn)),
  );
  const canSave = rows.length > 0 && invalid.length === 0;

  const save = () => {
    if (!canSave) {
      toast.error('Проверьте колонки и реквизиты');
      return;
    }
    importOrganizations.mutate(
      { rows, updateExisting: true },
      {
        onSuccess: (value) => {
          setResult(value);
          toast.success(`Импорт: добавлено ${value.created}, обновлено ${value.updated}`);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" asChild title="К организациям">
          <Link to="/organizations">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Импорт организаций</h1>
          <p className="text-sm text-muted-foreground">
            Загрузите список генподрядчиков из Excel и укажите, где наименование, ИНН и ОГРН.
          </p>
        </div>
      </div>

      {!loaded ? (
        <Card>
          <CardContent className="pt-6">
            <FileDropzone
              onFile={openFile}
              hint="Список организаций в Excel (.xlsx, .xls). До 20 МБ."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Разметка файла</CardTitle>
              <CardDescription>
                Выберите лист и строку заголовка. Даты и реквизиты проверяются до сохранения.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel>Лист</FieldLabel>
                  <SimpleSelect
                    value={loaded.sheetName}
                    onChange={(value) => value && changeSheet(value)}
                    options={loaded.workbook.sheets.map((sheet) => ({
                      value: sheet.sheet,
                      label: sheet.sheet,
                    }))}
                    aria-label="Лист файла"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="org-header-row">Строка заголовка</FieldLabel>
                  <NumberInput
                    id="org-header-row"
                    min={1}
                    max={grid?.rows.length ?? 1}
                    value={headerRow}
                    onChange={(e) => setHeaderRow(Number(e.target.value) || 1)}
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ROLES.map(({ role, label, required }) => (
                  <Field key={role}>
                    <FieldLabel>
                      {label}
                      {required && <span className="text-destructive"> *</span>}
                    </FieldLabel>
                    <SimpleSelect
                      value={mapping[role] === undefined ? null : String(mapping[role])}
                      onChange={(value) =>
                        setMapping((prev) => {
                          const next = { ...prev };
                          if (value === null) delete next[role];
                          else next[role] = Number(value);
                          return next;
                        })
                      }
                      options={columns}
                      noneLabel="Не использовать"
                      aria-label={label}
                    />
                  </Field>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={rows.length ? 'secondary' : 'outline'}>
                  Найдено строк: {rows.length}
                </Badge>
                {invalid.length > 0 && (
                  <Badge variant="destructive">Ошибки реквизитов: {invalid.length}</Badge>
                )}
                <Button variant="outline" size="sm" className="ml-auto" asChild>
                  <Link to="/organizations">Отмена</Link>
                </Button>
                <Button onClick={save} disabled={!canSave || importOrganizations.isPending}>
                  <Upload />
                  Импортировать
                </Button>
              </div>
            </CardContent>
          </Card>

          {invalid.length > 0 && (
            <Card className="border-destructive/40">
              <CardContent className="py-3 text-sm">
                <div className="font-medium">Проверьте ИНН и ОГРН</div>
                <div className="text-muted-foreground">
                  Строки{' '}
                  {invalid
                    .slice(0, 8)
                    .map((row) => row.name)
                    .join(', ')}
                  {invalid.length > 8 ? ' и другие' : ''} не пройдут проверку контрольной суммы.
                  Исправьте файл или колонки.
                </div>
              </CardContent>
            </Card>
          )}

          {result && (
            <Card className="border-success/40">
              <CardContent className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <CheckCircle2 className="size-5 text-success" />
                <div>
                  <div className="font-medium">Импорт завершён</div>
                  <div className="text-muted-foreground">
                    Добавлено {result.created}, обновлено {result.updated}, пропущено{' '}
                    {result.skipped}.
                    {result.errors.length > 0 && ` Ошибок: ${result.errors.length}.`}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-auto"
                  onClick={() => navigate('/organizations')}
                >
                  Перейти к организациям
                </Button>
              </CardContent>
            </Card>
          )}

          <ListToolbar
            search={{ value: q, onChange: setQ, placeholder: 'Наименование, ИНН, ОГРН, адрес' }}
            active={q ? 1 : 0}
            onReset={() => setQ('')}
          />
          <DataList
            rows={filterByQuery(rows, q, (row) => [row.name, row.inn, row.ogrn, row.address])}
            rowKey={(row) => `${row.inn ?? row.name}-${row.ogrn ?? ''}`}
            pageSize={100}
            columns={[
              {
                key: 'name',
                header: 'Наименование',
                mobile: 'title',
                sortValue: (row) => row.name,
                cell: (row) => <span className="font-medium">{row.name}</span>,
              },
              {
                key: 'inn',
                header: 'ИНН',
                sortValue: (row) => row.inn,
                cell: (row) => (
                  <span className={innError(row.inn ?? '') ? 'text-destructive' : ''}>
                    {row.inn ?? '—'}
                  </span>
                ),
              },
              {
                key: 'ogrn',
                header: 'ОГРН',
                cell: (row) => (
                  <span className={ogrnError(row.ogrn ?? '') ? 'text-destructive' : ''}>
                    {row.ogrn ?? '—'}
                  </span>
                ),
              },
              {
                key: 'address',
                header: 'Адрес',
                mobile: 'body',
                cell: (row) => (
                  <span className="text-xs text-muted-foreground">{row.address ?? '—'}</span>
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
