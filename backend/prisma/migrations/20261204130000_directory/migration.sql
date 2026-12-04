-- AlterTable
ALTER TABLE "Act" ADD COLUMN     "objectId" UUID;

-- AlterTable
ALTER TABLE "Import" ADD COLUMN     "objectId" UUID;

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'other',
    "inn" TEXT,
    "ogrn" TEXT,
    "address" TEXT,
    "sro" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConstructionObject" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "institutionType" TEXT,
    "contractType" TEXT NOT NULL DEFAULT 'Договор субподряда',
    "contractNumber" TEXT,
    "contractDate" DATE,
    "copies" INTEGER NOT NULL DEFAULT 4,
    "additionalInfo" TEXT NOT NULL DEFAULT 'нет',
    "customerId" UUID,
    "generalContractorId" UUID,
    "contractorId" UUID,
    "designerId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConstructionObject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Representative" (
    "id" UUID NOT NULL,
    "fullName" TEXT NOT NULL,
    "position" TEXT NOT NULL,
    "headerText" TEXT NOT NULL,
    "signatureText" TEXT NOT NULL,
    "organizationId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Representative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RepresentativeDocument" (
    "id" UUID NOT NULL,
    "representativeId" UUID NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'order',
    "number" TEXT NOT NULL,
    "issuedAt" DATE,
    "validFrom" DATE,
    "validTo" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RepresentativeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObjectRepresentative" (
    "id" UUID NOT NULL,
    "objectId" UUID NOT NULL,
    "role" TEXT NOT NULL,
    "representativeId" UUID NOT NULL,
    "sort" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ObjectRepresentative_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_inn_key" ON "Organization"("inn");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_ogrn_key" ON "Organization"("ogrn");

-- CreateIndex
CREATE INDEX "Organization_name_idx" ON "Organization"("name");

-- CreateIndex
CREATE INDEX "Organization_kind_idx" ON "Organization"("kind");

-- CreateIndex
CREATE INDEX "ConstructionObject_name_idx" ON "ConstructionObject"("name");

-- CreateIndex
CREATE INDEX "Representative_fullName_idx" ON "Representative"("fullName");

-- CreateIndex
CREATE INDEX "Representative_organizationId_idx" ON "Representative"("organizationId");

-- CreateIndex
CREATE INDEX "RepresentativeDocument_representativeId_validFrom_validTo_idx" ON "RepresentativeDocument"("representativeId", "validFrom", "validTo");

-- CreateIndex
CREATE INDEX "ObjectRepresentative_representativeId_idx" ON "ObjectRepresentative"("representativeId");

-- CreateIndex
CREATE UNIQUE INDEX "ObjectRepresentative_objectId_role_key" ON "ObjectRepresentative"("objectId", "role");

-- CreateIndex
CREATE INDEX "Act_objectId_idx" ON "Act"("objectId");

-- CreateIndex
CREATE INDEX "Import_objectId_idx" ON "Import"("objectId");

-- AddForeignKey
ALTER TABLE "Import" ADD CONSTRAINT "Import_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "ConstructionObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Act" ADD CONSTRAINT "Act_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "ConstructionObject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstructionObject" ADD CONSTRAINT "ConstructionObject_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstructionObject" ADD CONSTRAINT "ConstructionObject_generalContractorId_fkey" FOREIGN KEY ("generalContractorId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstructionObject" ADD CONSTRAINT "ConstructionObject_contractorId_fkey" FOREIGN KEY ("contractorId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConstructionObject" ADD CONSTRAINT "ConstructionObject_designerId_fkey" FOREIGN KEY ("designerId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Representative" ADD CONSTRAINT "Representative_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RepresentativeDocument" ADD CONSTRAINT "RepresentativeDocument_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "Representative"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjectRepresentative" ADD CONSTRAINT "ObjectRepresentative_objectId_fkey" FOREIGN KEY ("objectId") REFERENCES "ConstructionObject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjectRepresentative" ADD CONSTRAINT "ObjectRepresentative_representativeId_fkey" FOREIGN KEY ("representativeId") REFERENCES "Representative"("id") ON DELETE CASCADE ON UPDATE CASCADE;
