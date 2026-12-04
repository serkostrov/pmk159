-- CreateTable
CREATE TABLE "QualityDocument" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "actText" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'other',
    "number" TEXT,
    "documentDate" DATE,
    "validUntil" DATE,
    "note" TEXT,
    "pdfFileKey" TEXT,
    "pdfFileName" TEXT,
    "pdfMime" TEXT,
    "pdfSize" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QualityDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "QualityDocument_name_idx" ON "QualityDocument"("name");
