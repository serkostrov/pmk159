-- CreateTable
CREATE TABLE "ReferenceWork" (
    "id" UUID NOT NULL,
    "quarter" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReferenceWork_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ReferenceWork_quarter_idx" ON "ReferenceWork"("quarter");

-- CreateIndex
CREATE INDEX "ReferenceWork_code_idx" ON "ReferenceWork"("code");
