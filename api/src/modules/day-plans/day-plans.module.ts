import { Module } from '@nestjs/common';
import { PlacesModule } from '@/modules/places/places.module';
import { ListsModule } from '@/modules/lists/lists.module';
import { RoutesModule } from '@/modules/routes/routes.module';
import { WeatherModule } from '@/modules/weather/weather.module';
import { DayPlansController } from './day-plans.controller';
import { DayPlansService } from './day-plans.service';

@Module({
    imports: [PlacesModule, ListsModule, RoutesModule, WeatherModule],
    controllers: [DayPlansController],
    providers: [DayPlansService],
})
export class DayPlansModule {}
