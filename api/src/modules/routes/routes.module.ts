import { Module } from '@nestjs/common';
import { PlacesModule } from '@/modules/places/places.module';
import { RoutesController } from './routes.controller';
import { RoutesService } from './services/routes.service';
import { RoutePoisService } from './services/route-pois.service';
import { ScheduleService } from './services/schedule.service';

@Module({
    imports: [PlacesModule],
    controllers: [RoutesController],
    providers: [RoutesService, RoutePoisService, ScheduleService],
    exports: [ScheduleService, RoutesService],
})
export class RoutesModule {}
