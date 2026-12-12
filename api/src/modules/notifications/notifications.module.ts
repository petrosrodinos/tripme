import { Module } from '@nestjs/common';
import { WeatherModule } from '@/modules/weather/weather.module';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { RainAlertsService } from './rain-alerts.service';

@Module({
    imports: [WeatherModule],
    controllers: [NotificationsController],
    providers: [NotificationsService, RainAlertsService],
    exports: [NotificationsService],
})
export class NotificationsModule {}
