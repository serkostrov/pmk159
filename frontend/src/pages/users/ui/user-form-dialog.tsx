import { ROLE_LABELS, ROLES, type UserCreate, type UserDto, type UserUpdate } from '@contracts';
import { useEffect, useState } from 'react';
import { Field, FieldLabel } from '@/shared/ui/field';
import { FormDialog } from '@/shared/ui/form-dialog';
import { Input } from '@/shared/ui/input';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { TempPasswordField } from './temp-password-field';

type Props = {
  /** Создание нового пользователя */
  create: boolean;
  /** Редактирование существующего */
  edit: UserDto | null;
  submitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (body: UserCreate | UserUpdate, target?: UserDto) => void;
};

/** Создание и правка пользователя. При создании пароль задаёт администратор. */
export function UserFormDialog({ create, edit, submitting, onOpenChange, onSubmit }: Props) {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<string>('user');
  const [password, setPassword] = useState('');

  const open = create || !!edit;
  useEffect(() => {
    if (open) {
      setEmail(edit?.email ?? '');
      setFullName(edit?.fullName ?? '');
      setRole(edit?.role ?? 'user');
      setPassword('');
    }
  }, [open, edit]);

  const save = () => {
    const body: UserCreate | UserUpdate = {
      email: email.trim(),
      fullName: fullName.trim(),
      role: role as 'admin' | 'user',
      ...(!edit ? { password } : {}),
    };
    onSubmit(body, edit ?? undefined);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={edit ? `Изменить: ${edit.fullName}` : 'Новый пользователь'}
      description={
        edit
          ? 'Почта, ФИО и роль. Пароль меняется отдельно.'
          : 'Администратор задаёт почту, роль и временный пароль. При первом входе сотрудник сменит его сам.'
      }
      onSubmit={save}
      submitting={submitting}
      submitLabel={edit ? 'Сохранить' : 'Создать'}
    >
      <Field>
        <FieldLabel htmlFor="user-email">Почта — логин</FieldLabel>
        <Input
          id="user-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="inzh@pmk159.ru"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="user-name">ФИО</FieldLabel>
        <Input
          id="user-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Иванов Иван Иванович"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="user-role">Роль</FieldLabel>
        <SimpleSelect
          id="user-role"
          value={role}
          onChange={(v) => setRole(v ?? 'user')}
          options={ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
        />
      </Field>
      {!edit && <TempPasswordField id="user-password" value={password} onChange={setPassword} />}
    </FormDialog>
  );
}
