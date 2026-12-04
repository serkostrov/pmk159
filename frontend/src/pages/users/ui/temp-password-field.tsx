import { Button } from '@/shared/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/shared/ui/field';
import { Input } from '@/shared/ui/input';

/** Без похожих символов (0/O, 1/l/I): пароль администратор диктует или пересылает. */
const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Случайный временный пароль из 12 символов. */
export function generatePassword(length = 12): string {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/**
 * Временный пароль: виден открытым текстом — администратор передаёт его сотруднику,
 * а тот при первом входе обязан сменить. Кнопка «Сгенерировать» подставляет случайный.
 */
export function TempPasswordField({
  id,
  value,
  onChange,
  autoFocus,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>Временный пароль</FieldLabel>
      <div className="flex gap-2">
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          className="font-mono"
        />
        <Button type="button" variant="outline" onClick={() => onChange(generatePassword())}>
          Сгенерировать
        </Button>
      </div>
      <FieldDescription>
        Не короче 8 символов. Передайте пароль сотруднику: при входе система попросит сменить его.
      </FieldDescription>
    </Field>
  );
}
