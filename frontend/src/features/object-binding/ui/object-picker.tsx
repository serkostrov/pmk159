import { Link } from 'react-router';
import { Button } from '@/shared/ui/button';
import { Label } from '@/shared/ui/label';
import { SimpleSelect } from '@/shared/ui/simple-select';

type ObjectOption = { id: string; name: string };

type Props = {
  objects: readonly ObjectOption[];
  value: string | null;
  onChange: (objectId: string | null) => void;
  /** Объект, подобранный по строке «Стройка / Объект» и имени файла */
  suggested: ObjectOption | null;
  /** Значение подставлено подсказкой, а не выбрано вручную */
  auto: boolean;
  /** Что написано об объекте в самом файле */
  fileObject: string | null;
  loading?: boolean;
};

const clip = (text: string, max = 120) => (text.length > max ? `${text.slice(0, max)}…` : text);

/**
 * Объект для загружаемой КС-2. Из его карточки берутся шапка актов, участники, подписи и
 * дата договора, поэтому выбираем его до сохранения. Можно оставить пустым и привязать позже.
 */
export function ObjectPicker({
  objects,
  value,
  onChange,
  suggested,
  auto,
  fileObject,
  loading,
}: Props) {
  const other = suggested && value && suggested.id !== value ? suggested : null;

  return (
    <div className="space-y-1.5 border-t pt-3">
      <Label htmlFor="import-object">Объект</Label>
      <SimpleSelect
        id="import-object"
        value={value}
        onChange={onChange}
        options={objects.map((object) => ({ value: object.id, label: object.name }))}
        noneLabel="Без объекта"
        placeholder={loading ? 'Загружаем объекты…' : 'Без объекта'}
        disabled={loading}
        aria-label="Объект для КС-2"
        className="w-full"
      />
      <div className="space-y-1 text-xs text-muted-foreground">
        {fileObject && <div>В файле: «{clip(fileObject)}»</div>}
        {value && auto && <div className="text-success">Подобран по шапке файла — проверьте</div>}
        {other && (
          <div className="flex flex-wrap items-center gap-x-1.5">
            <span className="text-warning">По шапке файла похоже на «{clip(other.name, 60)}»</span>
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-xs"
              onClick={() => onChange(other.id)}
            >
              Выбрать
            </Button>
          </div>
        )}
        {!value && !loading && (
          <div className="text-warning">
            {objects.length === 0 ? (
              <>
                Объектов ещё нет —{' '}
                <Link to="/objects" className="underline underline-offset-2">
                  заведите объект
                </Link>
                , иначе шапка актов будет пустой.
              </>
            ) : (
              'Шапка актов будет пустой. Объект можно выбрать и после загрузки.'
            )}
          </div>
        )}
      </div>
    </div>
  );
}
