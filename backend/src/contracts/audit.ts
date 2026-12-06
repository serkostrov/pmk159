/**
 * Журнал действий: кто, что и когда сделал. Пишется автоматически на каждое изменение данных.
 * Каталог кодов действий — единый для сервера и фронта.
 */
import { z } from 'zod';
import { idSchema } from './common.js';
import { listQuery } from './list.js';

/** Каталог кодов действий и их подписей. Значение — { label, entity }. */
export const AUDIT_ACTIONS = {
  'auth.login': { label: 'Вход в систему', entity: 'auth' },
  'auth.login_failed': { label: 'Неверный вход', entity: 'auth' },
  'auth.locked': { label: 'Вход заблокирован', entity: 'auth' },
  'auth.logout': { label: 'Выход из системы', entity: 'auth' },
  'auth.logout_others': { label: 'Выход на других устройствах', entity: 'auth' },
  'auth.password_change': { label: 'Смена пароля', entity: 'auth' },
  'auth.email_change': { label: 'Смена почты', entity: 'auth' },
  'auth.password_reset_request': { label: 'Запрос сброса пароля', entity: 'auth' },
  'auth.password_reset': { label: 'Пароль сброшен по ссылке из письма', entity: 'auth' },
  'user.create': { label: 'Создан пользователь', entity: 'user' },
  'user.update': { label: 'Изменён пользователь', entity: 'user' },
  'user.password_reset': { label: 'Новый пароль', entity: 'user' },
  'user.delete': { label: 'Удалён пользователь', entity: 'user' },
  'user.restore': { label: 'Пользователь восстановлен', entity: 'user' },

  'import.create': { label: 'Загружен импорт', entity: 'import' },
  'import.update': { label: 'Изменён импорт', entity: 'import' },
  'import.delete': { label: 'Удалён импорт', entity: 'import' },
  'profile.create': { label: 'Составлен профиль разметки', entity: 'importProfile' },
  'profile.update': { label: 'Изменён профиль разметки', entity: 'importProfile' },
  'profile.delete': { label: 'Удалён профиль разметки', entity: 'importProfile' },

  'act.create': { label: 'Создан акт', entity: 'act' },
  'act.update': { label: 'Изменён акт', entity: 'act' },
  'act.delete': { label: 'Удалён акт', entity: 'act' },
  'act.merge': { label: 'Акты объединены', entity: 'act' },
  'act.renumber': { label: 'Акты перенумерованы', entity: 'act' },
  'act.marks': { label: 'Отметки печати и скачивания', entity: 'act' },
  'act.dates': { label: 'Расставлены даты', entity: 'act' },
  'act.recreate': { label: 'Акты пересобраны', entity: 'act' },
  'act.materials': { label: 'Изменена перепривязка материалов', entity: 'act' },
  'act.export': { label: 'Акты выгружены в Word', entity: 'act' },

  'work_link.create': { label: 'Создана связь работ', entity: 'workLink' },
  'work_link.delete': { label: 'Удалена связь работ', entity: 'workLink' },
  'place_rule.create': { label: 'Добавлено место', entity: 'placeRule' },
  'place_rule.delete': { label: 'Удалено место', entity: 'placeRule' },
  'sp_rule.create': { label: 'Добавлено правило СП', entity: 'spRule' },
  'sp_rule.delete': { label: 'Удалено правило СП', entity: 'spRule' },

  'organization.create': { label: 'Создана организация', entity: 'organization' },
  'organization.update': { label: 'Изменена организация', entity: 'organization' },
  'organization.delete': { label: 'Удалена организация', entity: 'organization' },
  'organization.import': { label: 'Импорт организаций', entity: 'organization' },

  'object.create': { label: 'Создан объект', entity: 'object' },
  'object.import': { label: 'Импорт объектов', entity: 'object' },
  'object.update': { label: 'Изменён объект', entity: 'object' },
  'object.delete': { label: 'Удалён объект', entity: 'object' },
  'object.representatives': { label: 'Изменены представители объекта', entity: 'object' },

  'representative.create': { label: 'Создан представитель', entity: 'representative' },
  'representative.update': { label: 'Изменён представитель', entity: 'representative' },
  'representative.delete': { label: 'Удалён представитель', entity: 'representative' },
  'representative.document.create': {
    label: 'Добавлен документ представителя',
    entity: 'representative',
  },
  'representative.document.update': {
    label: 'Изменён документ представителя',
    entity: 'representative',
  },
  'representative.document.delete': {
    label: 'Удалён документ представителя',
    entity: 'representative',
  },

  'quality.create': { label: 'Добавлен документ качества', entity: 'quality' },
  'quality.update': { label: 'Изменён документ качества', entity: 'quality' },
  'quality.delete': { label: 'Удалён документ качества', entity: 'quality' },
  'quality.pdf': { label: 'Загружен PDF документа', entity: 'quality' },
  'quality.apply': { label: 'Документация применена к актам', entity: 'quality' },

  'template.create': { label: 'Загружен шаблон', entity: 'template' },
  'template.default': { label: 'Шаблон выбран по умолчанию', entity: 'template' },
  'template.delete': { label: 'Удалён шаблон', entity: 'template' },

  'reference.import': { label: 'Импорт Трансмета', entity: 'reference' },
  'reference.delete': { label: 'Удалена работа Трансмета', entity: 'reference' },
  'reference.deleteQuarter': { label: 'Удалён квартал Трансмета', entity: 'reference' },
} as const;

export type AuditAction = keyof typeof AUDIT_ACTIONS;

export const AUDIT_ENTITY_LABELS: Record<string, string> = {
  auth: 'Вход и сеансы',
  user: 'Пользователи',
  import: 'Импорты',
  importProfile: 'Профили разметки',
  act: 'Акты',
  workLink: 'Связи работ',
  placeRule: 'Места',
  spRule: 'Правила СП',
  organization: 'Организации',
  object: 'Объекты',
  representative: 'Представители',
  quality: 'Документы качества',
  template: 'Шаблоны',
  reference: 'Трансмет',
};

/** Подписи полей в подробностях журнала («поле — было — стало»). */
export const AUDIT_FIELD_LABELS: Record<string, string> = {
  number: 'Номер',
  status: 'Статус',
  startDate: 'Дата начала',
  endDate: 'Дата окончания',
  works: 'п.1 Работы',
  materials: 'п.3 Материалы',
  scheme: 'п.4 Схемы',
  standards: 'п.6 Нормативы',
  subsequent: 'п.7 Последующие работы',
  section: 'Раздел',
  subsection: 'Подраздел',
  fullName: 'ФИО',
  email: 'Почта',
  role: 'Роль',
  numbers: 'Номера актов',
  body: 'Данные',
  file: 'Файл',
};

/** Строка журнала. */
export type AuditLogDto = {
  id: string;
  createdAt: string;
  userId: string | null;
  userName: string | null;
  action: AuditAction;
  entity: string | null;
  entityId: string | null;
  importId: string | null;
  objectId: string | null;
  summary: string;
  /** Обычно `{ поле: [было, стало] }`; у групповых действий — произвольные подробности */
  changes: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
};

export const AUDIT_SORTS = ['createdAt'] as const;

export const auditListQuerySchema = listQuery(AUDIT_SORTS).extend({
  userId: z.preprocess((v) => (v === '' || v === null ? undefined : v), idSchema.optional()),
  entity: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.string().trim().max(50).optional(),
  ),
  action: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.string().trim().max(50).optional(),
  ),
  from: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.iso.date().optional()),
  to: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.iso.date().optional()),
  importId: z.preprocess((v) => (v === '' || v === null ? undefined : v), idSchema.optional()),
  /** История одной сущности: акт, объект, представитель */
  entityId: z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.string().trim().max(100).optional(),
  ),
});
export type AuditListQuery = z.output<typeof auditListQuerySchema>;
