import { AUDIT_ACTIONS, AUDIT_ENTITY_LABELS } from '@contracts';
import { useState } from 'react';
import { Link } from 'react-router';
import { AuditActionBadge, AuditChanges, auditHref, useAuditPage } from '@/entities/audit';
import { useUsers } from '@/entities/user';
import { formatDateTime } from '@/shared/lib/format';
import { useListParams } from '@/shared/lib/use-list-params';
import { Card, CardContent } from '@/shared/ui/card';
import { DataList } from '@/shared/ui/data-list';
import { ChevronDown, ChevronRight, History } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { FilterSelect, ListToolbar, NothingFound } from '@/shared/ui/list-toolbar';
import { ListSkeleton } from '@/shared/ui/skeletons';

/** Журнал действий: кто и что менял в приложении. Видят обе роли. */
export function AuditPage() {
  const list = useListParams(['entity', 'action', 'userId', 'from', 'to'], {
    sort: 'createdAt',
    dir: 'desc',
  });
  // Раскрытые строки: подробности «поле — было — стало» прямо в строке
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const audit = useAuditPage(list.query);
  const users = useUsers();

  const rows = audit.data?.items ?? [];
  const userNameById = new Map((users.data ?? []).map((u) => [u.id, u.fullName]));

  const entityOptions = Object.entries(AUDIT_ENTITY_LABELS).map(([value, label]) => ({
    value,
    label,
  }));
  const actionOptions = (
    Object.entries(AUDIT_ACTIONS) as [keyof typeof AUDIT_ACTIONS, { label: string }][]
  ).map(([value, meta]) => ({ value, label: meta.label ?? value }));
  const userOptions = (users.data ?? []).map((u) => ({ value: u.id, label: u.fullName }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold">Журнал действий</h1>
          <p className="text-sm text-muted-foreground">
            Кто и что менял в приложении: входы, пользователи, импорты, акты, справочники.
          </p>
        </div>
      </div>

      <ListToolbar
        search={{
          value: list.q,
          onChange: list.setQ,
          placeholder: 'Поиск по описанию',
          loading: audit.isFetching && audit.isPlaceholderData,
        }}
        filters={
          <>
            <FilterSelect
              label="Раздел"
              value={list.filters.entity}
              onChange={(v) => list.setFilter('entity', v)}
              options={entityOptions}
            />
            <FilterSelect
              label="Действие"
              value={list.filters.action}
              onChange={(v) => list.setFilter('action', v)}
              options={actionOptions}
            />
            <FilterSelect
              label="Пользователь"
              value={list.filters.userId}
              onChange={(v) => list.setFilter('userId', v)}
              options={userOptions}
            />
            <div className="flex items-center gap-2">
              <Input
                type="date"
                aria-label="Период: с"
                title="Период: с"
                value={list.filters.from}
                max={list.filters.to || undefined}
                onChange={(e) => list.setFilter('from', e.target.value || null)}
                className="w-full sm:w-40"
              />
              <span className="text-muted-foreground">—</span>
              <Input
                type="date"
                aria-label="Период: по"
                title="Период: по"
                value={list.filters.to}
                min={list.filters.from || undefined}
                onChange={(e) => list.setFilter('to', e.target.value || null)}
                className="w-full sm:w-40"
              />
            </div>
          </>
        }
        active={list.active}
        onReset={list.reset}
      />

      {audit.isPending ? (
        <ListSkeleton rows={4} />
      ) : (
        <DataList
          rows={rows}
          rowKey={(row) => row.id}
          breakpoint="lg"
          onRowClick={(row) => row.changes && toggle(row.id)}
          sort={list.sortProps}
          pagination={list.pageProps(audit.data?.total ?? 0)}
          loading={audit.isPlaceholderData}
          empty={
            list.active ? (
              <NothingFound onReset={list.reset} />
            ) : (
              <Card>
                <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
                  <History className="size-8 text-muted-foreground" />
                  <div>
                    <div className="font-medium">Записей пока нет</div>
                    <div className="text-sm text-muted-foreground">
                      Журнал пополняется автоматически при работе с приложением.
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          }
          columns={[
            {
              key: 'createdAt',
              header: 'Когда и кто',
              sortKey: 'createdAt',
              sortLabel: 'Дата',
              mobile: 'title',
              cell: (row) => {
                // ФИО — на момент действия; если человека потом переименовали, ниже — текущее
                const current = row.userId ? userNameById.get(row.userId) : undefined;
                return (
                  <div className="min-w-0">
                    <div className="whitespace-nowrap">{formatDateTime(row.createdAt)}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {row.userName ?? 'Система'}
                      {current && current !== row.userName && ` (сейчас ${current})`}
                    </div>
                  </div>
                );
              },
            },
            {
              key: 'action',
              header: 'Действие',
              cell: (row) => <AuditActionBadge action={row.action} />,
            },
            {
              key: 'summary',
              header: 'Что',
              mobile: 'body',
              className: 'w-full min-w-72',
              cell: (row) => {
                const href = auditHref(row);
                const expanded = open.has(row.id);
                return (
                  <div className="min-w-0 text-sm">
                    <div className="flex items-start gap-1">
                      {row.changes && (
                        <span className="mt-0.5 shrink-0 text-muted-foreground">
                          {expanded ? (
                            <ChevronDown className="size-4" />
                          ) : (
                            <ChevronRight className="size-4" />
                          )}
                        </span>
                      )}
                      {href ? (
                        <Link
                          to={href}
                          onClick={(e) => e.stopPropagation()}
                          className="break-words text-info hover:underline"
                        >
                          {row.summary}
                        </Link>
                      ) : (
                        <span className="break-words">{row.summary || '—'}</span>
                      )}
                    </div>
                    {expanded && row.changes && <AuditChanges changes={row.changes} />}
                  </div>
                );
              },
            },
          ]}
        />
      )}
    </div>
  );
}
