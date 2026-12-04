-- CreateTable
CREATE TABLE "Act" (
    "id" UUID NOT NULL,
    "importId" UUID NOT NULL,
    "workPositionId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "section" TEXT,
    "subsection" TEXT,
    "works" TEXT NOT NULL,
    "materials" JSONB NOT NULL DEFAULT '[]',
    "scheme" TEXT,
    "standards" TEXT NOT NULL DEFAULT '',
    "subsequent" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ready',
    "notes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "manualMaterials" JSONB NOT NULL DEFAULT '{}',
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Act_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkLink" (
    "id" UUID NOT NULL,
    "field" TEXT NOT NULL DEFAULT 'name',
    "from" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlaceRule" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "place" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlaceRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SpRule" (
    "id" UUID NOT NULL,
    "prefix" TEXT NOT NULL,
    "standards" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SpRule_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Act_importId_order_idx" ON "Act"("importId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "Act_importId_workPositionId_key" ON "Act"("importId", "workPositionId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkLink_field_from_key" ON "WorkLink"("field", "from");

-- CreateIndex
CREATE UNIQUE INDEX "PlaceRule_source_key" ON "PlaceRule"("source");

-- CreateIndex
CREATE UNIQUE INDEX "SpRule_prefix_key" ON "SpRule"("prefix");

-- AddForeignKey
ALTER TABLE "Act" ADD CONSTRAINT "Act_importId_fkey" FOREIGN KEY ("importId") REFERENCES "Import"("id") ON DELETE CASCADE ON UPDATE CASCADE;
