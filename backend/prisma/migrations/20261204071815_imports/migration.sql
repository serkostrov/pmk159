-- CreateTable
CREATE TABLE "Import" (
    "id" UUID NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "sheetName" TEXT NOT NULL,
    "sheetNames" JSONB NOT NULL,
    "header" JSONB NOT NULL,
    "mapping" JSONB NOT NULL,
    "confidence" JSONB NOT NULL,
    "rowOverrides" JSONB NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "meta" JSONB NOT NULL,
    "checks" JSONB NOT NULL,
    "positionsCount" INTEGER NOT NULL,
    "works" INTEGER NOT NULL DEFAULT 0,
    "corrections" INTEGER NOT NULL DEFAULT 0,
    "materials" INTEGER NOT NULL DEFAULT 0,
    "negative" INTEGER NOT NULL DEFAULT 0,
    "sections" INTEGER NOT NULL DEFAULT 0,
    "costSum" DOUBLE PRECISION,
    "totalLabel" TEXT,
    "totalValue" DOUBLE PRECISION,
    "profileId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Import_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportPosition" (
    "id" UUID NOT NULL,
    "importId" UUID NOT NULL,
    "row" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "seq" TEXT,
    "pos" TEXT,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "codeNote" TEXT,
    "unit" TEXT NOT NULL,
    "qty" DOUBLE PRECISION,
    "price" DOUBLE PRECISION,
    "cost" DOUBLE PRECISION,
    "section" TEXT,
    "subsection" TEXT,
    "notes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "excluded" TEXT,

    CONSTRAINT "ImportPosition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportProfile" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sheetName" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "header" JSONB NOT NULL,
    "mapping" JSONB NOT NULL,
    "rowOverrides" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ImportProfile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Import_createdAt_idx" ON "Import"("createdAt");

-- CreateIndex
CREATE INDEX "Import_fingerprint_idx" ON "Import"("fingerprint");

-- CreateIndex
CREATE INDEX "ImportPosition_importId_row_idx" ON "ImportPosition"("importId", "row");

-- CreateIndex
CREATE INDEX "ImportProfile_updatedAt_idx" ON "ImportProfile"("updatedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ImportProfile_fingerprint_sheetName_key" ON "ImportProfile"("fingerprint", "sheetName");

-- AddForeignKey
ALTER TABLE "Import" ADD CONSTRAINT "Import_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ImportProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImportPosition" ADD CONSTRAINT "ImportPosition_importId_fkey" FOREIGN KEY ("importId") REFERENCES "Import"("id") ON DELETE CASCADE ON UPDATE CASCADE;
