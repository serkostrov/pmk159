import type { RepresentativeDocumentDto, RepresentativeDto } from '../../contracts/index.js';
import type { Representative, RepresentativeDocument } from '../../generated/prisma/client.js';

export const isoDate = (value: Date | null): string | null =>
  value ? value.toISOString().slice(0, 10) : null;

export const dbDate = (value: string | null | undefined): Date | null | undefined =>
  value === null ? null : value ? new Date(`${value}T00:00:00.000Z`) : undefined;

type DocumentRow = RepresentativeDocument;
type RepresentativeRow = Representative & {
  organization: { id: string; name: string } | null;
  documents?: DocumentRow[];
};

export const toDocumentDto = (row: DocumentRow): RepresentativeDocumentDto => ({
  id: row.id,
  representativeId: row.representativeId,
  kind: row.kind as RepresentativeDocumentDto['kind'],
  number: row.number,
  issuedAt: isoDate(row.issuedAt),
  validFrom: isoDate(row.validFrom),
  validTo: isoDate(row.validTo),
  note: row.note,
});

export const toRepresentativeDto = (row: RepresentativeRow): RepresentativeDto => ({
  id: row.id,
  fullName: row.fullName,
  position: row.position,
  headerText: row.headerText,
  signatureText: row.signatureText,
  organizationId: row.organizationId,
  organization: row.organization ? { id: row.organization.id, name: row.organization.name } : null,
  documents: (row.documents ?? [])
    .map(toDocumentDto)
    .sort((a, b) =>
      (b.validFrom ?? b.issuedAt ?? '').localeCompare(a.validFrom ?? a.issuedAt ?? ''),
    ),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});
