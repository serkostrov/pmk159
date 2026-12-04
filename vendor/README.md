# vendor

`xlsx-0.20.3.tgz` — SheetJS Community Edition с официального CDN (https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz). В npm лежит устаревшая 0.18.5 с известными уязвимостями, а установка по ссылке не проходит проверку целостности pnpm 10. SheetJS сам рекомендует класть архив в репозиторий.

SHA-256: `8dc73fc3b00203e72d176e85b50938627c7b086e607c682e8d3c22c02bb99fe8`

Обновление: скачать новую версию с cdn.sheetjs.com, заменить файл и путь в `backend/package.json` и `frontend/package.json`, `pnpm install`.
