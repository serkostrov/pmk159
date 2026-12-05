import { type DragEvent, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { FileSpreadsheet, Upload } from '@/shared/ui/icons';

type Props = {
  onFile: (file: File) => void;
  disabled?: boolean;
  hint?: string;
  /** Крупная подпись; по умолчанию — про смету и КС-2 */
  title?: string;
};

/** Выбор файла сметы или КС-2: кнопка или перетаскивание. */
export function FileDropzone({ onFile, disabled, hint, title }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const pick = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onFile(file);
  };

  const onDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setOver(false);
    if (!disabled) pick(e.dataTransfer.files);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={cn(
        'group flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-card px-6 py-12 text-center transition-colors outline-none',
        'hover:border-primary/50 focus-visible:border-ring focus-visible:ring-4 focus-visible:ring-ring/15',
        'disabled:pointer-events-none disabled:opacity-60',
        over ? 'border-primary bg-primary-soft/50' : 'border-input',
      )}
    >
      {/* Объёмная плитка — как стрелка «в документ» на иллюстрации входа */}
      <span className="mb-1 flex size-16 items-center justify-center rounded-2xl bg-linear-to-br from-primary-from to-primary-to text-primary-foreground shadow-[0_10px_20px_-8px_color-mix(in_oklab,var(--primary)_70%,transparent)] transition-transform group-hover:-translate-y-0.5">
        {over ? <FileSpreadsheet className="size-8" /> : <Upload className="size-8" />}
      </span>
      <span className="text-base font-semibold">
        {over ? 'Отпустите файл' : (title ?? 'Перетащите смету или КС-2 сюда')}
      </span>
      <span className="text-sm text-muted-foreground">
        {hint ?? 'Или нажмите, чтобы выбрать файл Excel (.xlsx, .xls). До 20 МБ.'}
      </span>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          pick(e.target.files);
          e.target.value = '';
        }}
      />
    </button>
  );
}
