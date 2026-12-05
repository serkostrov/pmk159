import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import { Audit } from '../../common/audit/audit.decorators.js';
import {
  idSchema,
  type ObjectDetails,
  type ObjectListItem,
  type ObjectsImportResult,
  type OrganizationDto,
  type OrganizationsImportResult,
  objectInputSchema,
  objectListQuerySchema,
  objectRepresentativesSchema,
  objectsImportSchema,
  organizationInputSchema,
  organizationListQuerySchema,
  organizationsImportSchema,
  type Page,
  type RepresentativeDocumentDto,
  type RepresentativeDto,
  representativeDocumentInputSchema,
  representativeInputSchema,
  representativeListQuerySchema,
} from '../../contracts/index.js';
import { ObjectsService } from './objects.service.js';
import { OrganizationsService } from './organizations.service.js';
import { RepresentativesService } from './representatives.service.js';

@ApiTags('organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  /** Весь справочник — для выпадающих списков. */
  @Get()
  list(): Promise<OrganizationDto[]> {
    return this.organizations.list();
  }

  /** Страница справочника с поиском, сортировкой и фильтрами. */
  @Get('page')
  page(
    @Query({ schema: organizationListQuerySchema })
    query: z.output<typeof organizationListQuerySchema>,
  ): Promise<Page<OrganizationDto>> {
    return this.organizations.page(query);
  }

  @Audit('organization.import')
  @Post('import')
  import(
    @Body({ schema: organizationsImportSchema })
    body: z.output<typeof organizationsImportSchema>,
  ): Promise<OrganizationsImportResult> {
    return this.organizations.import(body);
  }

  @Audit('organization.create')
  @Post()
  create(
    @Body({ schema: organizationInputSchema })
    body: z.output<typeof organizationInputSchema>,
  ): Promise<OrganizationDto> {
    return this.organizations.create(body);
  }

  @Audit('organization.update')
  @Patch(':id')
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: organizationInputSchema })
    body: z.output<typeof organizationInputSchema>,
  ): Promise<OrganizationDto> {
    return this.organizations.update(id, body);
  }

  @Audit('organization.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.organizations.remove(id);
  }
}

@ApiTags('objects')
@Controller('objects')
export class ObjectsController {
  constructor(private readonly objects: ObjectsService) {}

  @Get()
  list(): Promise<ObjectListItem[]> {
    return this.objects.list();
  }

  @Get('page')
  page(
    @Query({ schema: objectListQuerySchema }) query: z.output<typeof objectListQuerySchema>,
  ): Promise<Page<ObjectListItem>> {
    return this.objects.page(query);
  }

  @Get(':id')
  get(@Param('id', { schema: idSchema }) id: string): Promise<ObjectDetails> {
    return this.objects.get(id);
  }

  @Audit('object.import')
  @Post('import')
  import(
    @Body({ schema: objectsImportSchema }) body: z.output<typeof objectsImportSchema>,
  ): Promise<ObjectsImportResult> {
    return this.objects.import(body);
  }

  @Audit('object.create')
  @Post()
  create(
    @Body({ schema: objectInputSchema }) body: z.output<typeof objectInputSchema>,
  ): Promise<ObjectDetails> {
    return this.objects.create(body);
  }

  @Audit('object.update')
  @Patch(':id')
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: objectInputSchema }) body: z.output<typeof objectInputSchema>,
  ): Promise<ObjectDetails> {
    return this.objects.update(id, body);
  }

  @Audit('object.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.objects.remove(id);
  }

  @Audit('object.representatives')
  @Put(':id/representatives')
  setRepresentatives(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: objectRepresentativesSchema })
    body: z.output<typeof objectRepresentativesSchema>,
  ): Promise<ObjectDetails> {
    return this.objects.setRepresentatives(id, body);
  }
}

@ApiTags('representatives')
@Controller('representatives')
export class RepresentativesController {
  constructor(private readonly representatives: RepresentativesService) {}

  @Get()
  list(): Promise<RepresentativeDto[]> {
    return this.representatives.list();
  }

  @Get('page')
  page(
    @Query({ schema: representativeListQuerySchema })
    query: z.output<typeof representativeListQuerySchema>,
  ): Promise<Page<RepresentativeDto>> {
    return this.representatives.page(query);
  }

  @Get(':id')
  get(@Param('id', { schema: idSchema }) id: string): Promise<RepresentativeDto> {
    return this.representatives.get(id);
  }

  @Audit('representative.create')
  @Post()
  create(
    @Body({ schema: representativeInputSchema })
    body: z.output<typeof representativeInputSchema>,
  ): Promise<RepresentativeDto> {
    return this.representatives.create(body);
  }

  @Audit('representative.update')
  @Patch(':id')
  update(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: representativeInputSchema })
    body: z.output<typeof representativeInputSchema>,
  ): Promise<RepresentativeDto> {
    return this.representatives.update(id, body);
  }

  @Audit('representative.delete')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', { schema: idSchema }) id: string): Promise<void> {
    await this.representatives.remove(id);
  }

  @Audit('representative.document.create')
  @Post(':id/documents')
  addDocument(
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: representativeDocumentInputSchema })
    body: z.output<typeof representativeDocumentInputSchema>,
  ): Promise<RepresentativeDocumentDto> {
    return this.representatives.addDocument(id, body);
  }

  @Audit('representative.document.update')
  @Patch(':id/documents/:documentId')
  updateDocument(
    @Param('id', { schema: idSchema }) id: string,
    @Param('documentId', { schema: idSchema }) documentId: string,
    @Body({ schema: representativeDocumentInputSchema })
    body: z.output<typeof representativeDocumentInputSchema>,
  ): Promise<RepresentativeDocumentDto> {
    return this.representatives.updateDocument(id, documentId, body);
  }

  @Audit('representative.document.delete')
  @Delete(':id/documents/:documentId')
  @HttpCode(204)
  async removeDocument(
    @Param('id', { schema: idSchema }) id: string,
    @Param('documentId', { schema: idSchema }) documentId: string,
  ): Promise<void> {
    await this.representatives.removeDocument(id, documentId);
  }
}
