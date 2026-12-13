import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { AnnouncementsService } from './services/announcements.service';
import { EmergencyCardsService } from './services/emergency-cards.service';
import { ItineraryService } from './services/itinerary.service';
import { TripAlertsService } from './services/trip-alerts.service';
import { TripsService } from './services/trips.service';
import { CreateAnnouncementDto, CreateItineraryItemDto, DeleteItineraryItemQuery, TripSettingsDto, UpdateItineraryItemDto } from './dto/workspace.dto';
import { AlertQuerySchema, type AlertQueryType } from './dto/workspace-query.schema';

/** A trip's operations for the agency's staff: itinerary, announcements, alerts, emergency cards and settings. */
@ApiTags('Agency workspace')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('trips')
export class TripWorkspaceController {
    constructor(
        private readonly trips: TripsService,
        private readonly itinerary: ItineraryService,
        private readonly announcements: AnnouncementsService,
        private readonly alerts: TripAlertsService,
        private readonly cards: EmergencyCardsService,
    ) {}

    @Patch(':id/settings')
    @ApiOperation({ summary: 'Drift alert distance, review link and next-trip offer (owners)' })
    updateSettings(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TripSettingsDto) {
        return this.trips.updateSettings(userId, id, dto);
    }

    @Get(':id/itinerary')
    listItinerary(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.itinerary.list(userId, id);
    }

    @Post(':id/itinerary')
    @PerMinute(120)
    @ApiOperation({ summary: 'Add an itinerary entry (travellers are notified unless notify=false)' })
    createItem(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateItineraryItemDto) {
        return this.itinerary.create(userId, id, dto);
    }

    @Patch(':id/itinerary/:itemId')
    @ApiOperation({ summary: 'Change an entry; travellers get "Lunch moved to 13:30"' })
    updateItem(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() dto: UpdateItineraryItemDto) {
        return this.itinerary.update(userId, id, itemId, dto);
    }

    @Delete(':id/itinerary/:itemId')
    removeItem(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('itemId', ParseUUIDPipe) itemId: string, @Query() q: DeleteItineraryItemQuery) {
        return this.itinerary.remove(userId, id, itemId, q.notify !== false);
    }

    @Get(':id/announcements')
    listAnnouncements(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.announcements.list(userId, id);
    }

    @Post(':id/announcements')
    @PerMinute(10)
    @ApiOperation({ summary: 'Broadcast to the trip or one group (push, SMS fallback when configured)' })
    announce(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAnnouncementDto) {
        return this.announcements.create(userId, id, dto);
    }

    @Get(':id/alerts')
    listAlerts(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(AlertQuerySchema)) q: AlertQueryType) {
        return this.alerts.listForTrip(userId, id, q);
    }

    @Get(':id/emergency-cards')
    @ApiOperation({ summary: "Travellers' emergency cards (staff, only while the trip runs)" })
    emergencyCards(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.cards.forTrip(userId, id);
    }
}

/** Acting on an alert. */
@ApiTags('Agency workspace')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('trip-alerts')
export class TripAlertsController {
    constructor(private readonly alerts: TripAlertsService) {}

    @Post(':id/resolve')
    @ApiOperation({ summary: 'Mark handled' })
    resolve(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.alerts.resolve(userId, id);
    }

    @Post(':id/apply')
    @ApiOperation({ summary: 'Apply a weather suggestion: swap the outdoor and indoor stops' })
    apply(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.alerts.applyWeather(userId, id);
    }
}
