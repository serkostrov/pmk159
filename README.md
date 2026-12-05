# ИД-Мастер

Исполнительная документация из сметы и КС-2: акты освидетельствования скрытых работ (АОСР), общий журнал работ, реестр ИД. Заказчик — ООО «ПМК №159», договор № 171126-2.

План и этапы — [docs/PLAN.md](docs/PLAN.md). Правила разработки — [AGENTS.md](AGENTS.md).

## Разработка в Docker (hot reload)

Нужен только Docker — Node и pnpm на машине не нужны.

```bash
docker compose --profile dev up --build   # или pnpm docker:dev
```

Фронтенд — http://localhost:5175, вход admin@user.ru / password1234. При старте контейнеры сами ставят зависимости, накатывают миграции и создают пользователя. Правки в `frontend/` подхватывает Vite (HMR, без перезагрузки страницы), в `backend/` — `nest --watch`: API перезапускается за 2–3 с. Порт фронта меняется через `DEV_WEB_PORT`.

- Исходники монтируются в контейнеры, а `node_modules` и `backend/dist` живут в томах Docker: пакеты собраны под Linux и не мешают запуску на хосте.
- Новая зависимость в `package.json`: `docker compose --profile dev up deps` (или перезапуск всего стека).
- Команды внутри контейнера: `docker compose exec backend-dev pnpm test`, `… pnpm test:e2e` (база `idmaster_test` в том же PostgreSQL), `… pnpm exec prisma migrate dev --name …` для новой миграции, `docker compose exec -w /app backend-dev pnpm lint`.
- Тесты на файлах заказчика (`../`) в контейнере пропускаются: эти материалы в контейнер не монтируются.
- Логи: `pnpm docker:dev:logs`, остановка: `pnpm docker:dev:down`. База и файлы сохраняются в томах между запусками.

## Запуск на хосте

Нужны Node 22, pnpm 10 и Docker (для PostgreSQL).

```bash
pnpm install
cp backend/.env.example backend/.env
pnpm infra:up          # PostgreSQL на localhost:5434
pnpm db:migrate        # схема БД
pnpm db:seed           # пользователь admin@user.ru / password1234
pnpm dev               # API :3001, фронтенд http://localhost:5175
```

Всё приложение в Docker, как на сервере: `pnpm app:up` → http://localhost:8081.

## Демо-стенд для заказчика

Все организации, люди и сметы — вымышленные.

1. Пустая база с пользователем (`pnpm db:seed`, почта и пароль — из `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`).
2. Наполнение через API, как обычный клиент: 3 объекта, 24 акта с датами и сертификатами, справочники, «Трансмет», шаблон АОСР, второй пользователь.

   ```bash
   DEMO_API=https://адрес-стенда DEMO_EMAIL=… DEMO_PASSWORD=… pnpm --filter backend demo:fill
   ```
3. Тестовый пакет — файлы, которые заказчик загружает сам, и PDF-инструкция со сценарием полного цикла:

   ```bash
   pnpm --filter backend demo:pack   # → ../Тестовый пакет (рядом с репозиторием, в git не идёт)
   ```

   Пакет ссылается на организации демо-базы по ИНН (`backend/scripts/demo-world.ts`), поэтому заливать его нужно на стенд, наполненный `demo:fill`. PDF печатает Chrome без окна (`CHROME=…`).

## Проверки

```bash
pnpm lint && pnpm typecheck && pnpm test
pnpm --filter backend test:e2e   # нужна база idmaster_test (см. .github/workflows/ci.yml)
```
