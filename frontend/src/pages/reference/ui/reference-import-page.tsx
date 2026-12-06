import type { ReferenceWorkInput } from '@contracts';
import { cellText, columnLetter, type Grid, pickSheet, readWorkbook, type Workbook } from '@core';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useImportReference, useReferenceQuarters } from '@/entities/reference';
import { FileDropzone } from '@/features/import-file';
import { errorMessage } from '@/shared/api/http';
import { filterByQuery } from '@/shared/lib/search';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { Field, FieldLabel } from '@/shared/ui/field';
import { ArrowLeft, Upload } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { ListToolbar } from '@/shared/ui/list-toolbar';
import { NumberInput } from '@/shared/ui/number-input';
import { SimpleSelect } from '@/shared/ui/simple-select';

type Role = 'code' | 'name' | 'unit';
type Mapping = Partial<Record<Role, number>>;

const ROLES: { role: Role; label: string; keys: string[]; required?: boolean }[] = [
  { role: 'code', label: 'Код', keys: ['код', 'шифр', 'обоснован'] },
  { role: 'name', label: 'Наименование', keys: ['наимен', 'работ'], required: true },
  { role: 'unit', label: 'Единица', keys: ['ед', 'изм'] },
];

const norm = (value: string) => value.toLowerCase().replace(/ё/g, 'е').trim();

const detect = (grid: Grid) => {
  for (let row = 0; row < Math.min(grid.rows.length, 40); row += 1) {
    const cells = grid.rows[row] ?? [];
    const mapping: Mapping = {};
    for (const { role, keys } of ROLES) {
      const column = cells.findIndex((cell) =>
        keys.some((key) => norm(cellText(cell)).includes(key)),
      );
      if (column >= 0) mapping[role] = column;
    }
    if (mapping.name !== undefined && Object.keys(mapping).length >= 2) {
      return { headerRow: row + 1, mapping };
    }
  }
  return { headerRow: 1, mapping: {} as Mapping };
};

/** Текущий квартал в формате `2026-Q4`: так кварталы правильно сортируются на сервере. */
const currentQuarter = () => {
  const now = new Date();
  return `${now.getFullYear()}-Q${Math.floor(now.getMonth() / 3) + 1}`;
};

/** Импорт квартала «Трансмет» через ту же разметку колонок, что у смет. */
export function ReferenceImportPage() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const importWorks = useImportReference();
  const quarters = useReferenceQuarters();
  // «Заменить» со страницы базы приходит с кварталом в адресе
  const [params] = useSearchParams();
  const replacing = params.get('quarter');
  const [loaded, setLoaded] = useState<{
    file: File;
    workbook: Workbook;
    sheetName: string;
  } | null>(null);
  const [headerRow, setHeaderRow] = useState(1);
  const [mapping, setMapping] = useState<Mapping>({});
  const [quarter, setQuarter] = useState(() => replacing || currentQuarter());
  const existing = quarters.data?.find((row) => row.quarter === quarter.trim());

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

  const rows = useMemo<ReferenceWorkInput[]>(() => {
    if (!grid || mapping.name === undefined) return [];
    return grid.rows
      .slice(headerRow)
      .map((cells) => {
        const text = (role: Role) => {
          const column = mapping[role];
          return column === undefined ? '' : cellText(cells[column] ?? null).trim();
        };
        return { code: text('code'), name: text('name'), unit: text('unit') };
      })
      .filter((row) => row.name);
  }, [grid, headerRow, mapping]);

  const save = () => {
    if (!quarter.trim() || !rows.length) {
      toast.error('Укажите квартал и колонку с наименованием');
      return;
    }
    importWorks.mutate(
      { quarter: quarter.trim(), rows },
      {
        onSuccess: (result) => {
          toast.success(
            `Импортировано ${result.imported} работ${result.duplicates ? `, дублей ${result.duplicates}` : ''}`,
          );
          navigate(`/reference?quarter=${encodeURIComponent(result.quarter)}`);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" asChild title="К базе">
          <Link to="/reference">
            <ArrowLeft />
          </Link>
        </Button>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">
            {replacing ? `Замена квартала ${replacing}` : 'Импорт Трансмет'}
          </h1>
          <p className="text-sm text-muted-foreground">
            {replacing
              ? 'Загрузите исправленный файл: старые работы квартала заменятся новыми целиком.'
              : 'Код, наименование и единица. Квартал заменяется целиком.'}
          </p>
        </div>
      </div>

      {!loaded ? (
        <Card>
          <CardContent className="pt-6">
            <FileDropzone
              onFile={openFile}
              title="Перетащите файл базы «Трансмет» сюда"
              hint="Или нажмите, чтобы выбрать Excel (.xlsx, .xls)."
            />
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Разметка файла</CardTitle>
              <CardDescription>Укажите лист, строку заголовка и квартал.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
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
                  <FieldLabel htmlFor="ref-header">Строка заголовка</FieldLabel>
                  <NumberInput
                    id="ref-header"
                    min={1}
                    max={grid?.rows.length ?? 1}
                    value={headerRow}
                    onChange={(e) => setHeaderRow(Number(e.target.value) || 1)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="ref-quarter">Квартал</FieldLabel>
                  <Input
                    id="ref-quarter"
                    value={quarter}
                    onChange={(e) => setQuarter(e.target.value)}
                    placeholder="2025-Q3"
                  />
                  {existing && (
                    <p className="text-xs text-warning">
                      Квартал уже загружен ({existing.count}): его работы заменятся этим файлом
                    </p>
                  )}
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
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
                  Найдено работ: {rows.length}
                </Badge>
                <Button variant="outline" size="sm" className="ml-auto" asChild>
                  <Link to="/reference">Отмена</Link>
                </Button>
                <Button onClick={save} disabled={!rows.length || importWorks.isPending}>
                  <Upload />
                  Импортировать
                </Button>
              </div>
            </CardContent>
          </Card>

          <ListToolbar
            search={{ value: q, onChange: setQ, placeholder: 'Код или наименование' }}
            active={q ? 1 : 0}
            onReset={() => setQ('')}
          />
          <DataList
            rows={filterByQuery(rows, q, (row) => [row.code, row.name, row.unit])}
            rowKey={(row) => `${row.code}-${row.name}`}
            pageSize={100}
            columns={[
              {
                key: 'code',
                header: 'Код',
                sortValue: (row) => row.code,
                cell: (row) => row.code || '—',
              },
              {
                key: 'name',
                header: 'Наименование',
                mobile: 'title',
                sortValue: (row) => row.name,
                cell: (row) => row.name,
              },
              {
                key: 'unit',
                header: 'Ед. изм.',
                sortValue: (row) => row.unit,
                cell: (row) => row.unit || '—',
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
