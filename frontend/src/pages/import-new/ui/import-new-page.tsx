import type { ImportPayload, ImportProfileDto, RowOverridesDto } from '@contracts';
import {
  analyzeSheet,
  COLUMN_ROLES,
  type ColumnMapping,
  type ColumnRole,
  type Grid,
  type HeaderInfo,
  overridesFromRules,
  pickSheet,
  ROW_KIND_LABELS,
  type RowKind,
  type RowOverrides,
  readWorkbook,
  rowKey,
  rulesFromOverrides,
  type SheetAnalysis,
  shiftHeader,
  suggestObject,
  type Workbook,
} from '@core';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useSaveImport } from '@/entities/import';
import { findProfile, useProfiles, useSaveProfile } from '@/entities/import-profile';
import { useObjects } from '@/entities/object';
import { FileDropzone } from '@/features/import-file';
import { ImportMarkup } from '@/features/import-markup';
import { ObjectPicker } from '@/features/object-binding';
import { errorMessage } from '@/shared/api/http';
import { formatMoney } from '@/shared/lib/format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { FileSpreadsheet } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

type Loaded = { file: File; workbook: Workbook; sheetName: string };

const toDtoRows = (rows: RowOverrides): RowOverridesDto =>
  Object.fromEntries(
    Object.entries(rows).map(([row, kind]) => [String(row), kind]),
  ) as RowOverridesDto;

const defaultProfileName = (file: File) => file.name.replace(/\.[^.]+$/, '').slice(0, 120);

export function ImportNewPage() {
  const navigate = useNavigate();
  const profiles = useProfiles();
  const saveImport = useSaveImport();
  const saveProfile = useSaveProfile();

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [reading, setReading] = useState(false);
  const [headerOverride, setHeaderOverride] = useState<HeaderInfo | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [rowOverrides, setRowOverrides] = useState<RowOverrides>({});
  const [profile, setProfile] = useState<ImportProfileDto | null>(null);
  const [checkedKey, setCheckedKey] = useState<string | null>(null);
  const [profileDialog, setProfileDialog] = useState(false);
  const [profileName, setProfileName] = useState('');

  // Пришли из карточки объекта — он выбран заранее; иначе подсказываем по шапке файла
  const [searchParams] = useSearchParams();
  const presetObjectId = searchParams.get('objectId');
  const objects = useObjects();
  // undefined — пользователь не выбирал: берём объект из адреса или подсказку
  const [objectChoice, setObjectChoice] = useState<string | null | undefined>(undefined);

  const grid = useMemo<Grid | null>(
    () => loaded?.workbook.sheets.find((s) => s.sheet === loaded.sheetName) ?? null,
    [loaded],
  );
  const auto = useMemo(() => (grid ? analyzeSheet(grid) : null), [grid]);
  const header = headerOverride ?? auto?.header ?? null;
  const base = useMemo(
    () => (grid && header ? analyzeSheet(grid, { header }) : null),
    [grid, header],
  );
  const effectiveMapping: ColumnMapping = mapping ?? base?.mapping ?? {};
  const analysis: SheetAnalysis | null = useMemo(
    () =>
      grid && header
        ? analyzeSheet(grid, { header, mapping: effectiveMapping, rows: rowOverrides })
        : null,
    [grid, header, effectiveMapping, rowOverrides],
  );

  const confidence = useMemo(() => {
    const out: Partial<Record<ColumnRole, number>> = {};
    for (const role of COLUMN_ROLES) {
      const column = effectiveMapping[role];
      if (column === undefined) continue;
      out[role] = column === base?.mapping[role] ? (base?.confidence[role] ?? 1) : 1;
    }
    return out;
  }, [base, effectiveMapping]);

  const objectList = objects.data ?? [];
  const suggestedObject = useMemo(
    () =>
      loaded ? suggestObject([analysis?.meta.object, loaded.file.name], objects.data ?? []) : null,
    [analysis?.meta.object, loaded, objects.data],
  );
  const presetObject = objectList.find((object) => object.id === presetObjectId) ?? null;
  const autoObjectId = presetObject?.id ?? suggestedObject?.id ?? null;
  const chosenObjectId = objectChoice === undefined ? autoObjectId : objectChoice;
  // Объект могли удалить, пока экран открыт, — не отправляем несуществующий
  const objectId = objectList.some((object) => object.id === chosenObjectId)
    ? chosenObjectId
    : null;

  const fileKey = loaded ? `${loaded.file.name}:${loaded.file.size}:${loaded.sheetName}` : null;

  // Профиль применяем один раз на файл и лист: дальше правки пользователя главнее
  useEffect(() => {
    if (!fileKey || checkedKey === fileKey || !auto || !loaded || !profiles.data) return;
    const found = findProfile(profiles.data, auto.fingerprint, loaded.sheetName);
    if (found && grid) {
      // Номера строк у нового файла свои: шапку сдвигаем, типы строк ищем по тексту
      const profileHeader = shiftHeader(found.header, found.headerAnchor, auto.header.start);
      setHeaderOverride(profileHeader);
      setMapping(found.mapping);
      setRowOverrides(overridesFromRules(grid, profileHeader, found.rowRules));
      setProfile(found);
      toast.success(`Применён профиль «${found.name}»`);
    }
    setCheckedKey(fileKey);
  }, [auto, checkedKey, fileKey, grid, loaded, profiles.data]);

  const resetMarkup = () => {
    setHeaderOverride(null);
    setMapping(null);
    setRowOverrides({});
    setProfile(null);
    setCheckedKey(null);
  };

  const openFile = async (file: File) => {
    if (!/\.(xlsx|xls)$/i.test(file.name)) {
      toast.error('Нужен файл Excel (.xlsx или .xls)');
      return;
    }
    setReading(true);
    try {
      const workbook = readWorkbook(new Uint8Array(await file.arrayBuffer()));
      const sheet = pickSheet(workbook);
      if (!sheet) throw new Error('В файле нет листов');
      setLoaded({ file, workbook, sheetName: sheet.sheet });
      resetMarkup();
    } catch {
      toast.error(
        'Не удалось прочитать файл. Пересохраните его в Excel (.xlsx) и попробуйте снова',
      );
    } finally {
      setReading(false);
    }
  };

  const replaceFile = () => {
    setLoaded(null);
    resetMarkup();
    // У нового файла своя шапка — подсказку объекта считаем заново
    setObjectChoice(undefined);
  };

  const changeSheet = (sheetName: string) => {
    setLoaded((l) => (l ? { ...l, sheetName } : l));
    resetMarkup();
  };

  const changeHeader = (next: HeaderInfo) => {
    setHeaderOverride(next);
    // Заголовки изменились — роли колонок и типы строк определяем заново
    setMapping(null);
    setRowOverrides({});
    setProfile(null);
  };

  const changeRole = (role: ColumnRole | null, column: number) => {
    setMapping((prev) => {
      const next = { ...(prev ?? effectiveMapping) };
      for (const r of COLUMN_ROLES) if (next[r] === column) delete next[r];
      if (role) next[role] = column;
      return next;
    });
    setProfile(null);
  };

  const changeRowKind = (row: number, kind: RowKind) => {
    setRowOverrides((prev) => ({ ...prev, [row]: kind }));
    setProfile(null);
  };

  const applyToSimilar = (row: number) => {
    const kind = analysis?.kinds[row];
    if (!kind || !grid) return;
    const key = rowKey(grid.rows[row] ?? []);
    if (!key || !header) return;
    const rows = grid.rows
      .map((r, index) => (index >= header.dataStart && rowKey(r) === key ? index : -1))
      .filter((index) => index >= 0);
    setRowOverrides((prev) => {
      const next = { ...prev };
      for (const index of rows) next[index] = kind;
      return next;
    });
    setProfile(null);
    toast.success(
      `Тип «${ROW_KIND_LABELS[kind]}» применён к ${rows.length} строкам с тем же началом`,
    );
  };

  const canSave = Boolean(
    analysis && header && analysis.checks.missingRoles.length === 0 && analysis.positions.length,
  );

  const save = () => {
    if (!loaded || !analysis || !header) return;
    const payload: ImportPayload = {
      sheetName: loaded.sheetName,
      header: headerOverride ?? undefined,
      mapping: effectiveMapping,
      rowOverrides: Object.keys(rowOverrides).length ? toDtoRows(rowOverrides) : undefined,
      profileId: profile?.id,
      objectId: objectId ?? undefined,
    };
    saveImport.mutate(
      { file: loaded.file, payload },
      {
        onSuccess: (result) => {
          toast.success(
            `Импорт сохранён: ${result.positionsCount} позиций на сумму ${formatMoney(result.costSum)}`,
          );
          navigate(`/imports/${result.id}`);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  const openProfileDialog = () => {
    if (!loaded) return;
    setProfileName(defaultProfileName(loaded.file));
    setProfileDialog(true);
  };

  const submitProfile = () => {
    if (!loaded || !analysis || !header || !grid) return;
    saveProfile.mutate(
      {
        name: profileName.trim(),
        sheetName: loaded.sheetName,
        fingerprint: auto?.fingerprint ?? analysis.fingerprint,
        header,
        headerAnchor: auto?.header.start ?? header.start,
        mapping: effectiveMapping,
        rowRules: rulesFromOverrides(grid, rowOverrides),
      },
      {
        onSuccess: (saved) => {
          setProfile(saved);
          setProfileDialog(false);
          toast.success(`Профиль «${saved.name}» сохранён`);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold">Загрузка сметы или КС-2</h1>
          <p className="text-sm text-muted-foreground">
            Файл разбирается здесь же, в браузере: проверьте колонки и строки до сохранения.
          </p>
          {presetObject && (
            <p className="mt-1 text-sm">
              Объект:{' '}
              <Link to={`/objects/${presetObject.id}`} className="font-medium hover:underline">
                {presetObject.name}
              </Link>
            </p>
          )}
        </div>
        {analysis && (
          <Badge variant="outline">
            {analysis.meta.kind === 'ks2'
              ? 'КС-2'
              : analysis.meta.kind === 'estimate'
                ? 'Смета'
                : 'Документ'}
          </Badge>
        )}
      </div>

      {!loaded ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Card>
            <CardContent>
              <FileDropzone onFile={openFile} disabled={reading} />
              {reading && <p className="mt-3 text-sm text-muted-foreground">Читаем файл…</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Как это работает</CardTitle>
              <CardDescription>Разметка запоминается, файл остаётся неизменным.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>
                1. Система находит шапку таблицы и раскладывает колонки: наименование, шифр,
                единица, количество, цена, стоимость.
              </p>
              <p>
                2. Проверьте подсвеченные колонки и типы строк. Сумма позиций должна сойтись с
                итоговой строкой файла.
              </p>
              <p>
                3. Сохраните импорт — позиции попадут в базу. «Сохранить как профиль» запомнит
                разметку для файлов такого же формата.
              </p>
              <p className="flex items-center gap-2 text-xs">
                <FileSpreadsheet className="size-4" />
                Принимаем .xlsx и .xls до 20 МБ.
              </p>
            </CardContent>
          </Card>
        </div>
      ) : (
        grid && (
          <ImportMarkup
            fileName={loaded.file.name}
            sheetNames={loaded.workbook.sheets.map((s) => s.sheet)}
            sheetName={loaded.sheetName}
            onSheetChange={changeSheet}
            grid={grid}
            header={header}
            analysis={analysis}
            mapping={effectiveMapping}
            confidence={confidence}
            rowOverrides={rowOverrides}
            profile={profile}
            canSave={canSave}
            saving={saveImport.isPending}
            savingProfile={saveProfile.isPending}
            onSave={save}
            onSaveProfile={openProfileDialog}
            onReplaceFile={replaceFile}
            onRoleChange={changeRole}
            onHeaderChange={changeHeader}
            onRowKindChange={changeRowKind}
            onApplyKindToSimilar={applyToSimilar}
            objectSlot={
              <ObjectPicker
                objects={objectList}
                value={objectId}
                onChange={setObjectChoice}
                suggested={suggestedObject}
                auto={objectChoice === undefined && !presetObject && objectId !== null}
                fileObject={analysis?.meta.object ?? null}
                loading={objects.isPending}
              />
            }
          />
        )
      )}

      <Dialog open={profileDialog} onOpenChange={setProfileDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Сохранить профиль разметки</DialogTitle>
            <DialogDescription>
              Файлы с такой же шапкой и листом «{loaded?.sheetName}» будут разбираться без правок.
              Ручные типы строк запоминаются по тексту строки и применяются ко всем строкам с таким
              же началом.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="profile-name">Название профиля</Label>
            <Input
              id="profile-name"
              value={profileName}
              maxLength={120}
              onChange={(e) => setProfileName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitProfile();
              }}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProfileDialog(false)}>
              Отмена
            </Button>
            <Button onClick={submitProfile} disabled={!profileName.trim() || saveProfile.isPending}>
              {saveProfile.isPending ? 'Сохраняем…' : 'Сохранить профиль'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
