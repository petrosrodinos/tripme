import { Module } from '@nestjs/common';
import { GroupsModule } from '@/modules/groups/groups.module';
import { JournalModule } from '@/modules/journal/journal.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { WeatherModule } from '@/modules/weather/weather.module';
import { ResendModule } from '@/integrations/notifications/resend/resend.module';
import { AgencyInvitesController } from './agency-invites.controller';
import { AgenciesController } from './agencies.controller';
import { AgencyWorkspaceController } from './agency-workspace.controller';
import { BrandingController, MyTripsController } from './my-trips.controller';
import { TripAlertsController, TripWorkspaceController } from './trip-workspace.controller';
import { TripsController } from './trips.controller';
import { AgenciesService } from './services/agencies.service';
import { AnnouncementsService } from './services/announcements.service';
import { BrandingService } from './services/branding.service';
import { CustomDomainService } from './services/custom-domain.service';
import { CustomersService } from './services/customers.service';
import { EmergencyCardsService } from './services/emergency-cards.service';
import { TravellerProfilesService } from './services/traveller-profiles.service';
import { ItineraryService } from './services/itinerary.service';
import { KnowledgeService } from './services/knowledge.service';
import { MyTripsService } from './services/my-trips.service';
import { OverviewService } from './services/overview.service';
import { PartnersService } from './services/partners.service';
import { TripAccessService } from './services/trip-access.service';
import { TripAlertsService } from './services/trip-alerts.service';
import { TripNotifyService } from './services/trip-notify.service';
import { TripsService } from './services/trips.service';

@Module({
    imports: [GroupsModule, ResendModule, NotificationsModule, WeatherModule, JournalModule],
    controllers: [AgenciesController, AgencyInvitesController, TripsController, AgencyWorkspaceController, TripWorkspaceController, TripAlertsController, MyTripsController, BrandingController],
    providers: [
        AgenciesService,
        TripsService,
        TripAccessService,
        TripNotifyService,
        CustomersService,
        OverviewService,
        BrandingService,
        CustomDomainService,
        KnowledgeService,
        ItineraryService,
        AnnouncementsService,
        TripAlertsService,
        EmergencyCardsService,
        TravellerProfilesService,
        PartnersService,
        MyTripsService,
    ],
})
export class AgenciesModule {}
