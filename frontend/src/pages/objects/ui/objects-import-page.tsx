import type { InstitutionType, ObjectImportRow, ObjectsImportResult } from '@contracts';
import {
  type Cell,
  cellText,
  columnLetter,
  type Grid,
  matchOrganization,
  normalizeOrgName,
  parseCellDate,
  pickSheet,
  readWorkbook,
  type Workbook,
} from '@core';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useImportObjects, useObjects } from '@/entities/object';
import { useOrganizations } from '@/entities/organization';
import { FileDropzone } from '@/features/import-file';
import { errorMessage } from '@/shared/api/http';
import { formatDate } from '@/shared/lib/format';
import { filterByQuery } from '@/shared/lib/search';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Checkbox } from '@/shared/ui/checkbox';
import { DataList } from '@/shared/ui/data-list';
import { Field, FieldLabel } from '@/shared/ui/field';
import { ArrowLeft, FileWarning, Upload } from '@/shared/ui/icons';
import { ListToolbar } from '@/shared/ui/list-toolbar';
import { NumberInput } from '@/shared/ui/number-input';
import { SimpleSelect } from '@/shared/ui/simple-select';

type Role =
  | 'name'
  | 'address'
  | 'institutionType'
  | 'contractType'
  | 'contractNumber'
  | 'contractDate'
  | 'copies'
  | 'customer'
  | 'generalContractor'
  | 'contractor'
  | 'designer';
type Mapping = Partial<Record<Role, number>>;
type ParticipantRole = 'customer' | 'generalContractor' | 'contractor' | 'designer';

/** Порядок — от узких заголовков к общим: колонка достаётся первой подходящей роли. */
const ROLES: { role: Role; label: string; required?: boolean; keys: string[] }[] = [
  { role: 'contractType', label: 'Вид договора', keys: ['вид договора', 'вид дог'] },
  { role: 'contractDate', label: 'Дата договора', keys: ['дата договора', 'дата'] },
  { role: 'contractNumber', label: 'Номер договора', keys: ['номер', '№', 'договор'] },
  { role: 'institutionType', label: 'Тип учреждения (ГКУ / ГБУ)', keys: ['тип', 'гку', 'гбу'] },
  { role: 'copies', label: 'Экземпляров акта', keys: ['экземпл', 'экз'] },
  { role: 'generalContractor', label: 'Генподрядчик', keys: ['генподряд', 'осуществляющ'] },
  { role: 'contractor', label: 'Исполнитель работ', keys: ['исполнит', 'выполнивш', 'подрядчик'] },
  { role: 'customer', label: 'Заказчик / застройщик', keys: ['заказчик', 'застройщик'] },
  { role: 'designer', label: 'Проектировщик', keys: ['проектиров', 'проектн'] },
  { role: 'address', label: 'Адрес', keys: ['адрес'] },
  { role: 'name', label: 'Наименование объекта', required: true, keys: ['наимен', 'объект'] },
];
/** На экране — в порядке карточки объекта. */
const ROLE_ORDER: Role[] = [
  'name',
  'address',
  'institutionType',
  'contractType',
  'contractNumber',
  'contractDate',
  'copies',
  'customer',
  'generalContractor',
  'contractor',
  'designer',
];
const PARTICIPANTS: { role: ParticipantRole; label: string }[] = [
  { role: 'customer', label: 'Заказчик' },
  { role: 'generalContractor', label: 'Генподрядчик' },
  { role: 'contractor', label: 'Исполнитель' },
  { role: 'designer', label: 'Проектировщик' },
];

const norm = (value: string) => value.toLowerCase().replace(/ё/g, 'е').trim();

const detect = (grid: Grid): { headerRow: number; mapping: Mapping } => {
  for (let row = 0; row < Math.min(grid.rows.length, 40); row += 1) {
    const cells = grid.rows[row] ?? [];
    const found: Mapping = {};
    const used = new Set<number>();
    for (const { role, keys } of ROLES) {
      const column = cells.findIndex((cell, index) => {
        if (used.has(index)) return false;
        const text = norm(cellText(cell));
        return Boolean(text) && keys.some((key) => text.includes(key));
      });
      if (column >= 0) {
        found[role] = column;
        used.add(column);
      }
    }
    if (found.name !== undefined && Object.keys(found).length >= 2) {
      return { headerRow: row + 1, mapping: found };
    }
  }
  return { headerRow: 1, mapping: {} };
};

const institutionOf = (text: string): InstitutionType | null => {
  const upper = text.toUpperCase();
  if (upper.includes('ГКУ')) return 'ГКУ';
  if (upper.includes('ГБУ')) return 'ГБУ';
  return null;
};

/** Строка файла: line — номер строки в Excel, notes — что не удалось разобрать. */
type FileRow = ObjectImportRow & { line: number; notes: string[] };

/** Импорт списка объектов: разметка колонок как у организаций, участники — по ИНН или названию. */
export function ObjectsImportPage() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const importObjects = useImportObjects();
  const { data: existingObjects = [] } = useObjects();
  const { data: organizations = [] } = useOrganizations();
  /** Отмеченные строки (номера строк Excel); null — отметка по умолчанию */
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const [loaded, setLoaded] = useState<{ workbook: Workbook; sheetName: string } | null>(null);
  const [headerRow, setHeaderRow] = useState(1);
  const [mapping, setMapping] = useState<Mapping>({});
  const [result, setResult] = useState<ObjectsImportResult | null>(null);

  const grid = useMemo(
    () => loaded?.workbook.sheets.find((sheet) => sheet.sheet === loaded.sheetName) ?? null,
    [loaded],
  );

  const applyDetect = (sheet: Grid) => {
    const auto = detect(sheet);
    setHeaderRow(auto.headerRow);
    setMapping(auto.mapping);
    setPicked(null);
  };

  const openFile = async (file: File) => {
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast.error('Нужен файл Excel (.xlsx или .xls)');
      return;
    }
    try {
      const workbook = readWorkbook(new Uint8Array(await file.arrayBuffer()));
      const sheet = pickSheet(workbook);
      if (!sheet) throw new Error('В файле нет листов');
      setLoaded({ workbook, sheetName: sheet.sheet });
      applyDetect(sheet);
      setResult(null);
    } catch {
      toast.error('Не удалось прочитать файл. Пересохраните его в Excel (.xlsx)');
    }
  };

  const changeSheet = (sheetName: string) => {
    if (!loaded) return;
    const next = loaded.workbook.sheets.find((sheet) => sheet.sheet === sheetName);
    if (!next) return;
    setLoaded({ ...loaded, sheetName });
    applyDetect(next);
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
    // Колонка A — индекс 0: сравниваем с undefined, а не на «ложность»
    if (!grid || mapping.name === undefined) return [];
    return grid.rows
      .slice(headerRow)
      .map((cells, index) => {
        const raw = (role: Role): Cell => {
          const column = mapping[role];
          return column === undefined ? null : (cells[column] ?? null);
        };
        const text = (role: Role) => cellText(raw(role)).trim();
        const notes: string[] = [];

        const typeText = text('institutionType');
        const institutionType = typeText ? institutionOf(typeText) : null;
        if (typeText && !institutionType) notes.push(`Тип «${typeText}» — не ГКУ и не ГБУ`);

        const dateCell = raw('contractDate');
        const contractDate = parseCellDate(dateCell);
        if (dateCell !== null && dateCell !== '' && !contractDate) {
          notes.push(`Дата договора «${cellText(dateCell)}» не распознана`);
        }

        const copiesText = text('copies');
        const copiesNumber = Number.parseInt(copiesText, 10);
        const copies = copiesNumber >= 1 && copiesNumber <= 100 ? copiesNumber : null;
        if (copiesText && !copies)
          notes.push(`Экземпляров «${copiesText}» — нужно число от 1 до 100`);

        return {
          line: headerRow + index + 1,
          notes,
          name: text('name'),
          address: text('address') || null,
          institutionType,
          contractType: text('contractType') || null,
          contractNumber: text('contractNumber') || null,
          contractDate,
          copies,
          customer: text('customer') || null,
          generalContractor: text('generalContractor') || null,
          contractor: text('contractor') || null,
          designer: text('designer') || null,
        };
      })
      .filter((row) => row.name);
  }, [grid, headerRow, mapping]);

  // Дубли — как на сервере: объект с тем же наименованием (регистр и кавычки не важны)
  const duplicates = useMemo(() => {
    const byName = new Map(existingObjects.map((o) => [normalizeOrgName(o.name), o]));
    const found = new Map<number, (typeof existingObjects)[number]>();
    for (const row of rows) {
      const match = byName.get(normalizeOrgName(row.name));
      if (match) found.set(row.line, match);
    }
    return found;
  }, [rows, existingObjects]);

  /** Участники строки, которых нет в справочнике организаций. */
  const missingOf = (row: FileRow) =>
    PARTICIPANTS.filter(
      ({ role }) => row[role] && !matchOrganization(row[role], organizations),
    ).map(({ role, label }) => `${label} «${row[role]}»`);

  const defaultPicked = useMemo(
    () => new Set(rows.filter((row) => !duplicates.has(row.line)).map((row) => row.line)),
    [rows, duplicates],
  );
  const checked = picked ?? defaultPicked;
  const selectedRows = rows.filter((row) => checked.has(row.line));
  const checkedDuplicates = selectedRows.filter((row) => duplicates.has(row.line)).length;
  const withNotes = rows.filter((row) => row.notes.length > 0 || missingOf(row).length > 0);
  const allChecked =
    rows.length > 0 && rows.every((row) => checked.has(row.line))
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
  const setAll = (on: boolean) => setPicked(new Set(on ? rows.map((row) => row.line) : []));
  const dropDuplicates = () =>
    setPicked(new Set([...checked].filter((line) => !duplicates.has(line))));

  const save = () => {
    if (!selectedRows.length) {
      toast.error('Отметьте строки для импорта');
      return;
    }
    importObjects.mutate(
      {
        rows: selectedRows.map(({ line: _line, notes: _notes, ...row }) => row),
        updateExisting: true,
      },
      {
        onSuccess: (value) => {
          toast.success(`Импорт: добавлено ${value.created}, обновлено ${value.updated}`);
          // Не найденные участники — не повод держать экран: объекты сохранены, говорим в уведомлении
          if (value.warnings.length) {
            const shown = value.warnings.slice(0, 3).map((w) => w.message);
            const more = value.warnings.length - shown.length;
            toast.warning('Часть участников не найдена — поля оставлены пустыми', {
              description: (
                <div className="space-y-0.5">
                  {shown.map((message) => (
                    <div key={message}>{message}</div>
                  ))}
                  {more > 0 && <div>и ещё {more}</div>}
                </div>
              ),
              duration: 10_000,
            });
          }
          // Все строки сохранились — экран импорта закрываем. Ошибки — остаёмся и показываем их
          if (value.errors.length === 0) {
            navigate('/objects');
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
        <Button variant="outline" size="icon" asChild title="К объектам">
          <Link to="/objects">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Импорт объектов</h1>
          <p className="text-sm text-muted-foreground">
            Список объектов из Excel: наименование, адрес, договор и участники. Участников ищем в
            справочнике организаций по ИНН, ОГРН или названию.
          </p>
        </div>
      </div>

      {!loaded ? (
        <Card>
          <CardContent className="pt-6">
            <FileDropzone
              onFile={openFile}
              title="Перетащите список объектов сюда"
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
                Выберите лист, строку заголовка и колонки. Обязательна только колонка с
                наименованием.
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
                  <FieldLabel htmlFor="object-header-row">Строка заголовка</FieldLabel>
                  <NumberInput
                    id="object-header-row"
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
                {ROLE_ORDER.map((role) => {
                  const { label, required } = ROLES.find((r) => r.role === role) ?? {
                    label: role,
                  };
                  return (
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
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={rows.length ? 'secondary' : 'outline'}>
                  Найдено строк: {rows.length}
                </Badge>
                <Badge variant={selectedRows.length ? 'default' : 'outline'}>
                  Отмечено: {selectedRows.length}
                </Badge>
                {duplicates.size > 0 && (
                  <Badge variant="warning">Уже в списке: {duplicates.size}</Badge>
                )}
                {withNotes.length > 0 && (
                  <Badge variant="info">С замечаниями: {withNotes.length}</Badge>
                )}
                <Button variant="outline" size="sm" className="ml-auto" asChild>
                  <Link to="/objects">{result ? 'Закрыть' : 'Отмена'}</Link>
                </Button>
                <Button onClick={save} disabled={!selectedRows.length || importObjects.isPending}>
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
                  <div className="font-medium">Уже есть в списке объектов: {duplicates.size}</div>
                  <div className="text-muted-foreground">
                    {checkedDuplicates > 0
                      ? `Отмечено дублей: ${checkedDuplicates}. Их карточки обновятся из файла, пустые ячейки ничего не затрут.`
                      : 'Объект с таким наименованием уже заведён. Галочки сняты — импортируем без них.'}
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

          {result && (
            <Card className="border-warning/40">
              <CardContent className="space-y-1 py-3 text-sm">
                <div className="font-medium">
                  Импорт завершён: добавлено {result.created}, обновлено {result.updated}
                  {result.skipped ? `, пропущено ${result.skipped}` : ''}
                </div>
                {[...result.errors, ...result.warnings].slice(0, 10).map((item) => (
                  <div key={`${item.row}-${item.message}`} className="text-muted-foreground">
                    {item.message}
                  </div>
                ))}
                <div className="flex justify-end pt-1">
                  <Button variant="outline" size="sm" onClick={() => navigate('/objects')}>
                    Перейти к объектам
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <ListToolbar
            search={{ value: q, onChange: setQ, placeholder: 'Наименование, адрес, договор' }}
            active={q ? 1 : 0}
            onReset={() => setQ('')}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAll(true)}
              disabled={!rows.length}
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
            rows={filterByQuery(rows, q, (row) => [row.name, row.address, row.contractNumber])}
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
                    disabled={!rows.length}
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
                    aria-label={`Импортировать «${row.name}»`}
                  />
                ),
              },
              {
                key: 'name',
                header: 'Объект',
                mobile: 'title',
                sortValue: (row) => row.name,
                cell: (row) => (
                  <div className="min-w-0">
                    <div className="font-medium">{row.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {row.address ?? 'Адрес не указан'}
                    </div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Статус',
                mobile: 'aside',
                sortValue: (row) => (duplicates.has(row.line) ? 1 : 0),
                cell: (row) =>
                  duplicates.has(row.line) ? (
                    <Badge variant="warning">Уже есть</Badge>
                  ) : (
                    <Badge variant="success">Новый</Badge>
                  ),
              },
              {
                key: 'contract',
                header: 'Договор',
                cell: (row) =>
                  row.contractNumber || row.contractDate ? (
                    <span className="text-sm">
                      {row.institutionType ? `${row.institutionType} · ` : ''}№{' '}
                      {row.contractNumber ?? '—'} от {formatDate(row.contractDate)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
              {
                key: 'participants',
                header: 'Участники',
                mobile: 'body',
                cell: (row) => {
                  const list = PARTICIPANTS.filter(({ role }) => row[role]);
                  if (!list.length) return <span className="text-muted-foreground">—</span>;
                  return (
                    <div className="space-y-0.5 text-xs">
                      {list.map(({ role, label }) => {
                        const org = matchOrganization(row[role], organizations);
                        return (
                          <div key={role} className={org ? '' : 'text-destructive'}>
                            <span className="text-muted-foreground">{label}: </span>
                            {org ? org.name : `${row[role]} — нет в справочнике`}
                          </div>
                        );
                      })}
                    </div>
                  );
                },
              },
              {
                key: 'notes',
                header: 'Замечания',
                mobile: 'body',
                cell: (row) =>
                  row.notes.length ? (
                    <div className="space-y-0.5 text-xs text-warning">
                      {row.notes.map((note) => (
                        <div key={note}>{note}</div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  ),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
