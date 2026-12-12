import { Module } from '@nestjs/common';
import { GroupsModule } from '@/modules/groups/groups.module';
import { ResendModule } from '@/integrations/notifications/resend/resend.module';
import { AgencyInvitesController } from './agency-invites.controller';
import { AgenciesController } from './agencies.controller';
import { TripsController } from './trips.controller';
import { AgenciesService } from './services/agencies.service';
import { TripsService } from './services/trips.service';

@Module({
    imports: [GroupsModule, ResendModule],
    controllers: [AgenciesController, AgencyInvitesController, TripsController],
    providers: [AgenciesService, TripsService],
})
export class AgenciesModule {}
