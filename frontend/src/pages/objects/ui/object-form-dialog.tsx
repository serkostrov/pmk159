import type { InstitutionType, ObjectDetails, ObjectInput, OrganizationDto } from '@contracts';
import { INSTITUTION_TYPES } from '@contracts';
import { useEffect, useState } from 'react';
import { AddressInput } from '@/features/suggest';
import { Field, FieldLabel } from '@/shared/ui/field';
import { FormDialog } from '@/shared/ui/form-dialog';
import { Input } from '@/shared/ui/input';
import { NumberInput } from '@/shared/ui/number-input';
import { SimpleSelect } from '@/shared/ui/simple-select';
import { Textarea } from '@/shared/ui/textarea';

type FormState = {
  name: string;
  address: string;
  institutionType: InstitutionType | '';
  contractType: string;
  contractNumber: string;
  contractDate: string;
  copies: string;
  additionalInfo: string;
  customerId: string | null;
  generalContractorId: string | null;
  contractorId: string | null;
  designerId: string | null;
};

const EMPTY: FormState = {
  name: '',
  address: '',
  institutionType: '',
  contractType: 'Договор субподряда',
  contractNumber: '',
  contractDate: '',
  copies: '4',
  additionalInfo: 'нет',
  customerId: null,
  generalContractorId: null,
  contractorId: null,
  designerId: null,
};

const toForm = (row: ObjectDetails): FormState => ({
  name: row.name,
  address: row.address ?? '',
  institutionType: row.institutionType ?? '',
  contractType: row.contractType,
  contractNumber: row.contractNumber ?? '',
  contractDate: row.contractDate ?? '',
  copies: String(row.copies),
  additionalInfo: row.additionalInfo,
  customerId: row.customer?.id ?? null,
  generalContractorId: row.generalContractor?.id ?? null,
  contractorId: row.contractor?.id ?? null,
  designerId: row.designer?.id ?? null,
});

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizations: OrganizationDto[];
  initial?: ObjectDetails | null;
  submitting: boolean;
  onSubmit: (body: ObjectInput) => void;
};

/** Карточка объекта в окне: реквизиты, договор и организации по ролям. */
export function ObjectFormDialog({
  open,
  onOpenChange,
  organizations,
  initial,
  submitting,
  onSubmit,
}: Props) {
  const [form, setForm] = useState<FormState>(EMPTY);

  useEffect(() => {
    if (open) setForm(initial ? toForm(initial) : EMPTY);
  }, [open, initial]);

  const options = organizations.map((org) => ({ value: org.id, label: org.name }));

  const submit = () => {
    onSubmit({
      name: form.name.trim(),
      address: form.address.trim() || null,
      institutionType: form.institutionType || null,
      contractType: form.contractType.trim() || 'Договор субподряда',
      contractNumber: form.contractNumber.trim() || null,
      contractDate: form.contractDate || null,
      copies: Number(form.copies) || 4,
      additionalInfo: form.additionalInfo.trim() || 'нет',
      customerId: form.customerId,
      generalContractorId: form.generalContractorId,
      contractorId: form.contractorId,
      designerId: form.designerId,
    });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={initial ? 'Карточка объекта' : 'Новый объект'}
      description="Из карточки берутся шапка АОСР, дата договора и участники."
      onSubmit={submit}
      submitting={submitting}
    >
      <Field>
        <FieldLabel htmlFor="object-name">Наименование объекта</FieldLabel>
        <Textarea
          id="object-name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="min-h-20"
          placeholder="Капитальный ремонт здания…"
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="object-address">Адрес</FieldLabel>
        <AddressInput
          id="object-address"
          value={form.address}
          onChange={(address) => setForm({ ...form, address })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel>Тип учреждения заказчика</FieldLabel>
          <SimpleSelect
            value={form.institutionType || null}
            onChange={(value) =>
              setForm({ ...form, institutionType: (value as InstitutionType | null) ?? '' })
            }
            options={INSTITUTION_TYPES.map((value) => ({ value, label: value }))}
            noneLabel="Не указан"
            aria-label="Тип учреждения заказчика"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="object-copies">Экземпляров акта</FieldLabel>
          <NumberInput
            id="object-copies"
            min={1}
            max={100}
            value={form.copies}
            onChange={(e) => setForm({ ...form, copies: e.target.value })}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="contract-type">Вид договора</FieldLabel>
          <Input
            id="contract-type"
            value={form.contractType}
            onChange={(e) => setForm({ ...form, contractType: e.target.value })}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="contract-number">Номер договора</FieldLabel>
          <Input
            id="contract-number"
            value={form.contractNumber}
            onChange={(e) => setForm({ ...form, contractNumber: e.target.value })}
          />
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor="contract-date">Дата договора — старт «Расставить даты»</FieldLabel>
        <Input
          id="contract-date"
          type="date"
          value={form.contractDate}
          onChange={(e) => setForm({ ...form, contractDate: e.target.value })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field>
          <FieldLabel>Застройщик / технический заказчик</FieldLabel>
          <SimpleSelect
            value={form.customerId}
            onChange={(value) => setForm({ ...form, customerId: value })}
            options={options}
            noneLabel="Не выбрана"
            aria-label="Застройщик"
          />
        </Field>
        <Field>
          <FieldLabel>Лицо, осуществляющее строительство</FieldLabel>
          <SimpleSelect
            value={form.generalContractorId}
            onChange={(value) => setForm({ ...form, generalContractorId: value })}
            options={options}
            noneLabel="Не выбрана"
            aria-label="Генподрядчик"
          />
        </Field>
        <Field>
          <FieldLabel>Лицо, выполнившее работы</FieldLabel>
          <SimpleSelect
            value={form.contractorId}
            onChange={(value) => setForm({ ...form, contractorId: value })}
            options={options}
            noneLabel="Не выбрана"
            aria-label="Исполнитель"
          />
        </Field>
        <Field>
          <FieldLabel>Проектировщик</FieldLabel>
          <SimpleSelect
            value={form.designerId}
            onChange={(value) => setForm({ ...form, designerId: value })}
            options={options}
            noneLabel="Не выбран"
            aria-label="Проектировщик"
          />
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor="object-extra">Дополнительные сведения в акте</FieldLabel>
        <Input
          id="object-extra"
          value={form.additionalInfo}
          onChange={(e) => setForm({ ...form, additionalInfo: e.target.value })}
        />
      </Field>
    </FormDialog>
  );
}
