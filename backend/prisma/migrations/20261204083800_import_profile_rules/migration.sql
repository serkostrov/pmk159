-- Профиль хранит правила строк по тексту вместо номеров строк файла
-- и якорь шапки, чтобы сдвигать её вместе с найденным заголовком.
ALTER TABLE "ImportProfile" DROP COLUMN "rowOverrides",
ADD COLUMN     "headerAnchor" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rowRules" JSONB NOT NULL DEFAULT '[]';

-- У старых профилей якорь — их же шапка (без сдвига)
UPDATE "ImportProfile" SET "headerAnchor" = ("header"->>'start')::int;
