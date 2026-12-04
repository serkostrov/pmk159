# ИД-Мастер

Исполнительная документация из сметы и КС-2: акты освидетельствования скрытых работ (АОСР), общий журнал работ, реестр ИД. Заказчик — ООО «ПМК №159», договор № 171126-2.

План и этапы — [docs/PLAN.md](docs/PLAN.md). Правила разработки — [AGENTS.md](AGENTS.md).

## Запуск локально

Нужны Node 22, pnpm 10 и Docker.

```bash
pnpm install
cp backend/.env.example backend/.env
pnpm infra:up          # PostgreSQL на localhost:5434
pnpm db:migrate        # схема БД
pnpm db:seed           # пользователь admin@user.ru / password1234
pnpm dev               # API :3001, фронтенд http://localhost:5175
```

Всё приложение в Docker, как на сервере: `pnpm app:up` → http://localhost:8081.

## Проверки

```bash
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter backend test:e2e   # нужна база idmaster_test (см. .github/workflows/ci.yml)
```
