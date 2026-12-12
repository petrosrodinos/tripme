import { Module } from '@nestjs/common';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { GroupsController } from './groups.controller';
import { InvitesController } from './invites.controller';
import { LocationController } from './location.controller';
import { GroupsService } from './services/groups.service';
import { InvitesService } from './services/invites.service';
import { LocationsService } from './services/locations.service';
import { MeetingPointsService } from './services/meeting-points.service';
import { GroupRealtimeService } from './services/group-realtime.service';

@Module({
    imports: [NotificationsModule],
    controllers: [GroupsController, InvitesController, LocationController],
    providers: [GroupsService, InvitesService, LocationsService, GroupRealtimeService, MeetingPointsService],
    exports: [GroupsService],
})
export class GroupsModule {}
