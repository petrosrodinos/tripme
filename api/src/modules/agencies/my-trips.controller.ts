import { Body, Controller, Delete, Get, Headers, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { BrandingService } from './services/branding.service';
import { EmergencyCardsService } from './services/emergency-cards.service';
import { MyTripsService } from './services/my-trips.service';
import { PartnersService } from './services/partners.service';
import { TripAlertsService } from './services/trip-alerts.service';
import { PartnerInterestDto, SosDto, TripQuestionDto } from './dto/workspace.dto';
import { TravellerProfileDto } from './dto/traveller-profile.dto';

/** The traveller's agency trips (spec §12.8–12.11). */
@ApiTags('My trips')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('me')
export class MyTripsController {
    constructor(
        private readonly trips: MyTripsService,
        private readonly alerts: TripAlertsService,
        private readonly partners: PartnersService,
        private readonly cards: EmergencyCardsService,
    ) {}

    @Get('trips')
    @ApiOperation({ summary: 'Agency trips I travel on or guide, with each agency’s branding' })
    list(@CurrentUser('id') userId: string) {
        return this.trips.list(userId);
    }

    @Get('trips/:id')
    @ApiOperation({ summary: 'Itinerary, announcements, extras, guides, hotel and SOS state' })
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.trips.get(userId, id);
    }

    @Get('trips/:id/recap')
    @ApiOperation({ summary: 'Branded recap from my journal for the trip dates' })
    recap(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.trips.recap(userId, id);
    }

    @Post('trips/:id/sos')
    @PerMinute(5)
    @ApiOperation({ summary: "SOS: alerts the group's guides and the agency" })
    sos(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SosDto) {
        return this.alerts.sos(userId, id, dto);
    }

    @Delete('trips/:id/sos')
    @ApiOperation({ summary: "I'm OK: cancels my SOS" })
    cancelSos(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.alerts.cancelSos(userId, id);
    }

    @Post('trips/:id/partners/:partnerId/request')
    @PerMinute(20)
    @ApiOperation({ summary: 'Book / add a partner extra to my trip' })
    requestPartner(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('partnerId', ParseUUIDPipe) partnerId: string, @Body() dto: PartnerInterestDto) {
        return this.partners.requestBooking(userId, id, partnerId, dto);
    }

    @Delete('trips/:id/partners/:partnerId/request')
    cancelPartner(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('partnerId', ParseUUIDPipe) partnerId: string) {
        return this.partners.cancelBooking(userId, id, partnerId);
    }

    @Get('trips/:id/questions')
    questions(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.trips.questions(userId, id);
    }

    @Post('trips/:id/questions')
    @HttpCode(200)
    @PerMinute(10)
    @ApiOperation({ summary: 'Ask the AI guide about the trip' })
    ask(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TripQuestionDto, @Headers('accept-language') lang?: string) {
        return this.trips.ask(userId, id, dto.question, lang?.slice(0, 2));
    }

    @Get('emergency-card')
    myCard(@CurrentUser('id') userId: string) {
        return this.cards.mine(userId);
    }

    @Put('emergency-card')
    @ApiOperation({ summary: "Save my emergency card (my trips' staff can read it while a trip runs)" })
    saveCard(@CurrentUser('id') userId: string, @Body() dto: TravellerProfileDto) {
        return this.cards.save(userId, dto);
    }
}

/** Public: a custom domain's branding, before anyone signs in. */
@ApiTags('My trips')
@Controller('branding')
export class BrandingController {
    constructor(private readonly branding: BrandingService) {}

    @Get()
    @PerMinute(60)
    @ApiOperation({ summary: 'Branding of the agency serving the app on ?host= (null when none)' })
    async byHost(@Query('host') host?: string) {
        return { branding: host ? await this.branding.byHost(host.slice(0, 253)) : null };
    }

    @Get('manifest.webmanifest')
    @PerMinute(60)
    @ApiOperation({ summary: "Web app manifest for an agency's custom domain (?host=): its name, colour and icon" })
    async manifest(@Query('host') host: string | undefined, @Res() res: Response) {
        const manifest = host ? await this.branding.manifest(host) : null;
        if (!manifest) throw new NotFoundException('No agency app on this host');
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(JSON.stringify(manifest));
    }

    @Get('icon')
    @PerMinute(120)
    @ApiOperation({ summary: "App icon (square PNG, 192, 512 or 1024 px) for an agency's custom domain (?host=&size=)" })
    async icon(@Query('host') host: string | undefined, @Query('size') size: string | undefined, @Res() res: Response) {
        const png = host ? await this.branding.icon(host, Number(size) || 512) : null;
        if (!png) throw new NotFoundException('No agency app on this host');
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(png);
    }
}
