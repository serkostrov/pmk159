import type { OrganizationDto, OrganizationImportRow } from '@contracts';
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
import { useImportOrganizations, useOrganizations } from '@/entities/organization';
import { FileDropzone } from '@/features/import-file';
import { errorMessage } from '@/shared/api/http';
import { filterByQuery } from '@/shared/lib/search';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Checkbox } from '@/shared/ui/checkbox';
import { DataList } from '@/shared/ui/data-list';
import { Field, FieldLabel } from '@/shared/ui/field';
import { ArrowLeft, CheckCircle2, FileWarning, Upload } from '@/shared/ui/icons';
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

/** Строка файла: line — номер строки в Excel, по нему отмечаем галочки. */
type FileRow = OrganizationImportRow & { line: number };
type Duplicate = { org: OrganizationDto; by: 'ИНН' | 'ОГРН' | 'названию' };

const rowError = (row: OrganizationImportRow) =>
  (row.inn && innError(row.inn)) || (row.ogrn && ogrnError(row.ogrn)) || null;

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
  const { data: existingOrgs = [] } = useOrganizations();
  /** Отмеченные строки (номера строк Excel); null — отметка по умолчанию */
  const [picked, setPicked] = useState<Set<number> | null>(null);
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
      setPicked(null);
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
    setPicked(null);
  };

  const columns = grid
    ? Array.from({ length: grid.width }, (_, column) => ({
        value: String(column),
        label: `${columnLetter(column)} — ${
          cellText(grid.rows[headerRow - 1]?.[column] ?? null).slice(0, 40) || 'пусто'
        }`,
      }))
    : [];

  const rows = useMemo<FileRow[]>(() => {
    // Колонка A — индекс 0, поэтому сравниваем с undefined, а не на «ложность»
    if (!grid || mapping.name === undefined) return [];
    const body = grid.rows.slice(headerRow);
    return body
      .map((cells, index) => {
        const text = (role: Role) => {
          const column = mapping[role];
          return column === undefined ? '' : cellText(cells[column] ?? null).trim();
        };
        return {
          line: headerRow + index + 1,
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

  // Дубли ищем так же, как сервер при импорте: по ИНН, ОГРН или точному названию
  const findExisting = useMemo(() => {
    const byInn = new Map<string, OrganizationDto>();
    const byOgrn = new Map<string, OrganizationDto>();
    const byName = new Map<string, OrganizationDto>();
    for (const org of existingOrgs) {
      if (org.inn) byInn.set(org.inn, org);
      if (org.ogrn) byOgrn.set(org.ogrn, org);
      byName.set(norm(org.name), org);
    }
    return (row: OrganizationImportRow): Duplicate | null => {
      const inn = row.inn ? byInn.get(row.inn) : undefined;
      if (inn) return { org: inn, by: 'ИНН' };
      const ogrn = row.ogrn ? byOgrn.get(row.ogrn) : undefined;
      if (ogrn) return { org: ogrn, by: 'ОГРН' };
      const name = byName.get(norm(row.name));
      return name ? { org: name, by: 'названию' } : null;
    };
  }, [existingOrgs]);

  const duplicates = useMemo(() => {
    const found = new Map<number, Duplicate>();
    for (const row of rows) {
      const match = findExisting(row);
      if (match) found.set(row.line, match);
    }
    return found;
  }, [rows, findExisting]);

  const invalid = rows.filter((row) => rowError(row));

  // По умолчанию отмечены новые организации с верными реквизитами. Пока пользователь
  // не трогал галочки (picked = null), отметка следует за файлом и справочником.
  const defaultPicked = useMemo(
    () =>
      new Set(rows.filter((row) => !duplicates.has(row.line) && !rowError(row)).map((r) => r.line)),
    [rows, duplicates],
  );
  const checked = picked ?? defaultPicked;
  const selectable = rows.filter((row) => !rowError(row));
  const selectedRows = rows.filter((row) => checked.has(row.line));
  const checkedDuplicates = selectedRows.filter((row) => duplicates.has(row.line)).length;
  const allChecked =
    selectable.length > 0 && selectable.every((row) => checked.has(row.line))
      ? true
      : selectedRows.length > 0
        ? 'indeterminate'
        : false;

  const toggleOne = (line: number, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev ?? defaultPicked);
      if (on) next.add(line);
      else next.delete(line);
      return next;
    });
  const setAll = (on: boolean) => setPicked(new Set(on ? selectable.map((row) => row.line) : []));
  const dropDuplicates = () =>
    setPicked(new Set([...checked].filter((line) => !duplicates.has(line))));

  const canSave = selectedRows.length > 0;

  const save = () => {
    if (!canSave) {
      toast.error('Отметьте строки для импорта');
      return;
    }
    importOrganizations.mutate(
      { rows: selectedRows.map(({ line: _line, ...row }) => row), updateExisting: true },
      {
        onSuccess: (value) => {
          toast.success(`Импорт: добавлено ${value.created}, обновлено ${value.updated}`);
          // Всё сохранилось — возвращаемся к списку. Есть ошибки — остаёмся и показываем их
          if (value.errors.length === 0) {
            navigate('/organizations');
            return;
          }
          setResult(value);
          setPicked(null);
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
              title="Перетащите список организаций сюда"
              hint="Или нажмите, чтобы выбрать файл Excel (.xlsx, .xls). До 20 МБ."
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
                    onChange={(e) => {
                      setHeaderRow(Number(e.target.value) || 1);
                      setPicked(null);
                    }}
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
                      onChange={(value) => {
                        setPicked(null);
                        setMapping((prev) => {
                          const next = { ...prev };
                          if (value === null) delete next[role];
                          else next[role] = Number(value);
                          return next;
                        });
                      }}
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
                <Badge variant={selectedRows.length ? 'default' : 'outline'}>
                  Отмечено: {selectedRows.length}
                </Badge>
                {duplicates.size > 0 && (
                  <Badge variant="warning">Уже в справочнике: {duplicates.size}</Badge>
                )}
                {invalid.length > 0 && (
                  <Badge variant="destructive">Ошибки реквизитов: {invalid.length}</Badge>
                )}
                <Button variant="outline" size="sm" className="ml-auto" asChild>
                  <Link to="/organizations">{result ? 'Закрыть' : 'Отмена'}</Link>
                </Button>
                <Button onClick={save} disabled={!canSave || importOrganizations.isPending}>
                  <Upload />
                  Импортировать{selectedRows.length ? ` (${selectedRows.length})` : ''}
                </Button>
              </div>
            </CardContent>
          </Card>

          {duplicates.size > 0 && (
            <Card className="border-warning/40">
              <CardContent className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <FileWarning className="size-5 text-warning" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium">Уже есть в справочнике: {duplicates.size}</div>
                  <div className="text-muted-foreground">
                    {checkedDuplicates > 0
                      ? `Отмечено дублей: ${checkedDuplicates}. Их реквизиты в справочнике обновятся из файла.`
                      : 'Совпадение по ИНН, ОГРН или названию. Галочки с них сняты — импортируем без них.'}
                  </div>
                </div>
                {checkedDuplicates > 0 && (
                  <Button variant="outline" size="sm" onClick={dropDuplicates}>
                    Импортировать без них
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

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
                  {invalid.length > 8 ? ' и другие' : ''} не проходят проверку контрольной суммы и в
                  импорт не попадут. Исправьте файл или колонки.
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
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAll(true)}
              disabled={!selectable.length}
            >
              Отметить все
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAll(false)}
              disabled={!selectedRows.length}
            >
              Снять все
            </Button>
            <span className="text-sm text-muted-foreground">
              Импортируются только отмеченные строки
            </span>
          </div>
          <DataList
            rows={filterByQuery(rows, q, (row) => [row.name, row.inn, row.ogrn, row.address])}
            rowKey={(row) => String(row.line)}
            rowMuted={(row) => !checked.has(row.line)}
            pageSize={100}
            columns={[
              {
                key: 'select',
                header: (
                  <Checkbox
                    checked={allChecked}
                    onCheckedChange={(value) => setAll(value === true)}
                    disabled={!selectable.length}
                    aria-label="Отметить все"
                  />
                ),
                mobile: 'aside',
                className: 'w-8',
                interactive: true,
                cell: (row) => (
                  <Checkbox
                    checked={checked.has(row.line)}
                    onCheckedChange={(value) => toggleOne(row.line, value === true)}
                    disabled={Boolean(rowError(row))}
                    aria-label={`Импортировать «${row.name}»`}
                  />
                ),
              },
              {
                key: 'name',
                header: 'Наименование',
                mobile: 'title',
                sortValue: (row) => row.name,
                cell: (row) => <span className="font-medium">{row.name}</span>,
              },
              {
                key: 'status',
                header: 'Статус',
                mobile: 'aside',
                sortValue: (row) => (rowError(row) ? 2 : duplicates.has(row.line) ? 1 : 0),
                cell: (row) => {
                  const error = rowError(row);
                  if (error)
                    return <Badge variant="destructive">{error.split(' ')[0]} с ошибкой</Badge>;
                  const dup = duplicates.get(row.line);
                  if (dup) {
                    return (
                      <Badge variant="warning" title={`Совпадает по ${dup.by}: «${dup.org.name}»`}>
                        Уже есть · по {dup.by}
                      </Badge>
                    );
                  }
                  return <Badge variant="success">Новая</Badge>;
                },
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
