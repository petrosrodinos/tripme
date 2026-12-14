import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PartnerRequestStatus } from 'generated/prisma';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { Limits } from '@/shared/config/limits/limits.config';
import { BrandingService } from './services/branding.service';
import { CustomersService } from './services/customers.service';
import { KnowledgeService } from './services/knowledge.service';
import { OverviewService } from './services/overview.service';
import { PartnersService } from './services/partners.service';
import { TripAlertsService } from './services/trip-alerts.service';
import {
    AddCustomerToTripDto,
    CreateCustomerDto,
    CreateKnowledgeDto,
    CreatePartnerDto,
    UpdateBrandingDto,
    UpdateCustomerDto,
    UpdateKnowledgeDto,
    UpdatePartnerDto,
    UpdatePartnerRequestDto,
} from './dto/workspace.dto';
import {
    AlertQuerySchema,
    CustomerQuerySchema,
    KnowledgeQuerySchema,
    PartnerQuerySchema,
    type AlertQueryType,
    type CustomerQueryType,
    type KnowledgeQueryType,
    type PartnerQueryType,
} from './dto/workspace-query.schema';

/** The agency dashboard (spec §12.7–12.11): overview, CRM, branding, AI guide knowledge, partner places and alerts. */
@ApiTags('Agency workspace')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('agencies')
export class AgencyWorkspaceController {
    constructor(
        private readonly overview: OverviewService,
        private readonly customers: CustomersService,
        private readonly branding: BrandingService,
        private readonly knowledge: KnowledgeService,
        private readonly partners: PartnersService,
        private readonly alerts: TripAlertsService,
    ) {}

    @Get(':id/overview')
    @ApiOperation({ summary: "Today's trips, meetings and alerts, and the season in numbers" })
    getOverview(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.overview.get(userId, id);
    }

    // ───────────── Customers (CRM) ─────────────

    @Get(':id/customers')
    @ApiOperation({ summary: 'Customers: search, tag, trip and repeat filters' })
    listCustomers(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(CustomerQuerySchema)) q: CustomerQueryType) {
        return this.customers.list(userId, id, q);
    }

    @Get(':id/customers/export')
    @PerMinute(10)
    @Header('Content-Type', 'text/csv; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="customers.csv"')
    @ApiOperation({ summary: 'All customers as CSV' })
    exportCustomers(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.customers.exportCsv(userId, id);
    }

    @Post(':id/customers')
    @PerMinute(60)
    @ApiOperation({ summary: 'Add a customer by hand' })
    createCustomer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateCustomerDto) {
        return this.customers.create(userId, id, dto);
    }

    @Get(':id/customers/:customerId')
    getCustomer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('customerId', ParseUUIDPipe) customerId: string) {
        return this.customers.get(userId, id, customerId);
    }

    @Patch(':id/customers/:customerId')
    @ApiOperation({ summary: 'Edit contact details, notes and tags' })
    updateCustomer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('customerId', ParseUUIDPipe) customerId: string, @Body() dto: UpdateCustomerDto) {
        return this.customers.update(userId, id, customerId, dto);
    }

    @Delete(':id/customers/:customerId')
    @ApiOperation({ summary: 'Forget a customer (owners)' })
    removeCustomer(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('customerId', ParseUUIDPipe) customerId: string) {
        return this.customers.remove(userId, id, customerId);
    }

    @Post(':id/customers/:customerId/trips')
    @PerMinute(30)
    @ApiOperation({ summary: 'Invite the customer into a trip group' })
    addCustomerToTrip(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('customerId', ParseUUIDPipe) customerId: string, @Body() dto: AddCustomerToTripDto) {
        return this.customers.addToTrip(userId, id, customerId, dto);
    }

    // ───────────── Branding ─────────────

    @Get(':id/branding')
    getBranding(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.branding.get(userId, id);
    }

    @Patch(':id/branding')
    @ApiOperation({ summary: 'App name, colour, custom domain, contact and review links (owners)' })
    updateBranding(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBrandingDto) {
        return this.branding.update(userId, id, dto);
    }

    @Get(':id/branding/domain')
    @ApiOperation({ summary: 'Custom domain setup: the DNS records to add and the verification status (polled by the API)' })
    getDomain(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.branding.domain(userId, id);
    }

    @Post(':id/branding/domain/check')
    @HttpCode(200)
    @PerMinute(6)
    @ApiOperation({ summary: 'Check the custom domain DNS now (owners)' })
    checkDomain(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.branding.checkDomain(userId, id);
    }

    @Post(':id/branding/logo')
    @PerMinute(10)
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('logo', { limits: { fileSize: Limits.agency.maxLogoBytes, files: 1 } }))
    @ApiOperation({ summary: 'Upload the logo (owners)' })
    uploadLogo(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined) {
        if (!file) throw new BadRequestException('A logo image is required');
        return this.branding.uploadLogo(userId, id, file);
    }

    @Delete(':id/branding/logo')
    removeLogo(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.branding.removeLogo(userId, id);
    }

    // ───────────── AI guide knowledge ─────────────

    @Get(':id/knowledge')
    @ApiOperation({ summary: 'Notes for the AI guide: agency-wide, or one trip with ?trip_id' })
    listKnowledge(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(KnowledgeQuerySchema)) q: KnowledgeQueryType) {
        return this.knowledge.list(userId, id, q.trip_id);
    }

    @Post(':id/knowledge')
    @PerMinute(60)
    createKnowledge(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateKnowledgeDto) {
        return this.knowledge.create(userId, id, dto);
    }

    @Patch(':id/knowledge/:entryId')
    updateKnowledge(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('entryId', ParseUUIDPipe) entryId: string, @Body() dto: UpdateKnowledgeDto) {
        return this.knowledge.update(userId, id, entryId, dto);
    }

    @Delete(':id/knowledge/:entryId')
    removeKnowledge(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('entryId', ParseUUIDPipe) entryId: string) {
        return this.knowledge.remove(userId, id, entryId);
    }

    // ───────────── Partner places ─────────────

    @Get(':id/partners')
    @ApiOperation({ summary: 'Partner places (with ?trip_id: those shown on that trip)' })
    listPartners(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(PartnerQuerySchema)) q: PartnerQueryType) {
        return this.partners.list(userId, id, q.trip_id);
    }

    @Post(':id/partners')
    @PerMinute(60)
    createPartner(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreatePartnerDto) {
        return this.partners.create(userId, id, dto);
    }

    @Patch(':id/partners/:partnerId')
    updatePartner(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('partnerId', ParseUUIDPipe) partnerId: string, @Body() dto: UpdatePartnerDto) {
        return this.partners.update(userId, id, partnerId, dto);
    }

    @Delete(':id/partners/:partnerId')
    removePartner(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('partnerId', ParseUUIDPipe) partnerId: string) {
        return this.partners.remove(userId, id, partnerId);
    }

    @Get(':id/partner-requests')
    @ApiOperation({ summary: "Travellers' booking requests for partner places" })
    listRequests(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query('status') status?: string) {
        const s = status && (Object.values(PartnerRequestStatus) as string[]).includes(status) ? (status as PartnerRequestStatus) : undefined;
        return this.partners.requests(userId, id, s);
    }

    @Patch(':id/partner-requests/:requestId')
    @ApiOperation({ summary: 'Confirm or decline a booking request (the traveller is notified)' })
    updateRequest(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('requestId', ParseUUIDPipe) requestId: string, @Body() dto: UpdatePartnerRequestDto) {
        return this.partners.updateRequest(userId, id, requestId, dto);
    }

    // ───────────── Alerts ─────────────

    @Get(':id/alerts')
    @ApiOperation({ summary: 'SOS, drift, missed meeting point and weather alerts across trips' })
    listAlerts(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(AlertQuerySchema)) q: AlertQueryType) {
        return this.alerts.listForAgency(userId, id, q);
    }
}
