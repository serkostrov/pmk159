import type { UserDto } from '@contracts';
import { useEffect, useState } from 'react';
import { FormDialog } from '@/shared/ui/form-dialog';
import { generatePassword, TempPasswordField } from './temp-password-field';

type Props = {
  user: UserDto | null;
  submitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (password: string) => void;
};

/** Новый пароль от администратора — сотрудник сменит его при следующем входе. */
export function UserPasswordDialog({ user, submitting, onOpenChange, onSubmit }: Props) {
  const [password, setPassword] = useState('');

  const open = !!user;
  useEffect(() => {
    if (open) {
      setPassword(generatePassword());
    }
  }, [open]);

  const valid = password.length >= 8;
  const save = () => {
    if (!valid) return;
    onSubmit(password);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={user ? `Новый пароль: ${user.fullName}` : 'Новый пароль'}
      description="Все сеансы сотрудника завершатся. При следующем входе он сменит этот пароль."
      onSubmit={save}
      submitting={submitting}
      submitLabel="Выдать пароль"
    >
      <TempPasswordField id="reset-pass" value={password} onChange={setPassword} autoFocus />
    </FormDialog>
  );
}
