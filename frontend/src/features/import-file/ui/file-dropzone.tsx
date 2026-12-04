import { type DragEvent, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { FileSpreadsheet, Upload } from '@/shared/ui/icons';

type Props = {
  onFile: (file: File) => void;
  disabled?: boolean;
  hint?: string;
};

/** Выбор файла сметы или КС-2: кнопка или перетаскивание. */
export function FileDropzone({ onFile, disabled, hint }: Props) {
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
        'flex w-full flex-col items-center gap-3 rounded-xl border-2 border-dashed bg-card px-6 py-12 text-center transition-colors outline-none',
        'hover:border-primary/40 hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
        'disabled:pointer-events-none disabled:opacity-60',
        over ? 'border-primary bg-primary/5' : 'border-border',
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {over ? <FileSpreadsheet className="size-6" /> : <Upload className="size-6" />}
      </span>
      <span className="font-medium">
        {over ? 'Отпустите файл' : 'Перетащите смету или КС-2 сюда'}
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
