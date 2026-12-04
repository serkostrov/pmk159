-- Признак «акты собраны»: удаление всех актов вручную их больше не пересобирает
ALTER TABLE "Import" ADD COLUMN "actsBuiltAt" TIMESTAMP(3);

-- У импортов, где акты уже есть, — собраны
UPDATE "Import" i SET "actsBuiltAt" = CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Act" a WHERE a."importId" = i."id");
