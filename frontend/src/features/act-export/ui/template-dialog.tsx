import { useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  useDeleteTemplate,
  useSetDefaultTemplate,
  useTemplates,
  useUploadTemplate,
} from '@/entities/template';
import { errorMessage } from '@/shared/api/http';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Field, FieldLabel } from '@/shared/ui/field';
import { FileText, Trash2, Upload } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';

type Props = { open: boolean; onOpenChange: (open: boolean) => void };

/** Шаблон АОСР: встроенный или загруженный .docx с MERGEFIELD. */
export function TemplateDialog({ open, onOpenChange }: Props) {
  const templates = useTemplates();
  const upload = useUploadTemplate();
  const setDefault = useSetDefaultTemplate();
  const remove = useDeleteTemplate();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [unknown, setUnknown] = useState<string[]>([]);

  const submit = () => {
    if (!file) return;
    upload.mutate(
      { file, name },
      {
        onSuccess: (result) => {
          setUnknown(result.unknown);
          setFile(null);
          setName('');
          if (input.current) input.current.value = '';
          toast.success(
            result.unknown.length
              ? `Шаблон загружен, незнакомых полей: ${result.unknown.length}`
              : 'Шаблон загружен',
          );
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Шаблон АОСР</DialogTitle>
          <DialogDescription>
            Поля MERGEFIELD заменяются тегами автоматически. Форматирование шаблона сохраняется.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {(templates.data ?? []).map((template) => (
            <div
              key={template.id}
              className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm"
            >
              <FileText className="size-4 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{template.name}</span>
              {template.isDefault && <Badge>Основной</Badge>}
              {template.id !== 'builtin' && !template.isDefault && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setDefault.mutate(template.id, {
                      onSuccess: () => toast.success('Шаблон назначен основным'),
                      onError: (error) => toast.error(errorMessage(error)),
                    })
                  }
                >
                  Сделать основным
                </Button>
              )}
              {template.id !== 'builtin' && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  title="Удалить шаблон"
                  onClick={() =>
                    remove.mutate(template.id, {
                      onSuccess: () => toast.success('Шаблон удалён'),
                      onError: (error) => toast.error(errorMessage(error)),
                    })
                  }
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
        </div>

        <div className="space-y-3 border-t pt-3">
          <Field>
            <FieldLabel htmlFor="template-name">Название</FieldLabel>
            <Input
              id="template-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Например, АОСР заказчика"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="template-file">Файл .docx</FieldLabel>
            <Input
              id="template-file"
              ref={input}
              type="file"
              accept=".docx"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </Field>
          <Button onClick={submit} disabled={!file || upload.isPending}>
            <Upload />
            Загрузить шаблон
          </Button>
          {unknown.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-50/50 p-2 text-xs dark:bg-amber-950/10">
              Незнакомые поля: {unknown.join(', ')}. Они останутся пустыми; привязку можно добавить
              вручную через API.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
