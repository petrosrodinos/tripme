import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { ResendModule } from '@/integrations/notifications/resend/resend.module';
import { GroupsController } from './groups.controller';
import { JoinLinksController } from './join-links.controller';
import { InvitesController } from './invites.controller';
import { LocationController } from './location.controller';
import { GroupsService } from './services/groups.service';
import { InvitesService } from './services/invites.service';
import { LocationsService } from './services/locations.service';
import { MeetingPointsService } from './services/meeting-points.service';
import { GroupRealtimeService } from './services/group-realtime.service';
import { ArrivalsService } from './services/arrivals.service';

@Module({
    imports: [NotificationsModule, ResendModule],
    controllers: [GroupsController, InvitesController, JoinLinksController, LocationController],
    providers: [GroupsService, InvitesService, LocationsService, GroupRealtimeService, MeetingPointsService, ArrivalsService],
    exports: [GroupsService, InvitesService],
})
export class GroupsModule {}
