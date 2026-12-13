import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from './shared/config/env/env.module';
import { PrismaModule } from './core/databases/prisma/prisma.module';
import { AppCacheModule } from './shared/services/cache/cache.module';
import { RateLimitModule } from './shared/services/rate-limit/rate-limit.module';
import { ObservabilityModule } from './core/observability/observability.module';
import { JobsModule } from './core/jobs/jobs.module';
import { AuditModule } from './core/audit/audit.module';
import { GoogleIntegrationModule } from './integrations/google/google.module';
import { WikimediaIntegrationModule } from './integrations/wikimedia/wikimedia.module';
import { WeatherIntegrationModule } from './integrations/weather/weather.module';
import { PushIntegrationModule } from './integrations/push/push.module';
import { AiIntegrationModule } from './integrations/ai/ai.module';
import { GcsIntegrationModule } from './integrations/storage/gcs/gcs.module';
import { ThrottlerDefaults } from './shared/decorators/rate-limit.decorator';
import { UserThrottlerGuard } from './shared/guards/user-throttler.guard';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { UsersModule } from './modules/users/users.module';
import { PlacesModule } from './modules/places/places.module';
import { ListsModule } from './modules/lists/lists.module';
import { JournalModule } from './modules/journal/journal.module';
import { ConversationsModule } from './modules/conversations/conversations.module';
import { RoutesModule } from './modules/routes/routes.module';
import { WeatherModule } from './modules/weather/weather.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { DayPlansModule } from './modules/day-plans/day-plans.module';
import { OfflinePacksModule } from './modules/offline-packs/offline-packs.module';
import { AdminModule } from './modules/admin/admin.module';
import { HousekeepingModule } from './modules/housekeeping/housekeeping.module';
import { GroupsModule } from './modules/groups/groups.module';
import { AgenciesModule } from './modules/agencies/agencies.module';
import { GeocodingIntegrationModule } from './integrations/geocoding/geocoding.module';
import { SmsIntegrationModule } from '@/integrations/sms/sms.adapter';
import { AgencyContextModule } from '@/modules/agency-context/agency-context.service';
import { TimezoneModule } from './integrations/timezone/timezone.service';

@Module({
    imports: [
        ConfigModule,
        EventEmitterModule.forRoot(),
        ScheduleModule.forRoot(),
        ThrottlerModule.forRoot(ThrottlerDefaults),
        PrismaModule,
        AppCacheModule,
        RateLimitModule,
        ObservabilityModule,
        JobsModule,
        AuditModule,
        GoogleIntegrationModule,
        WikimediaIntegrationModule,
        WeatherIntegrationModule,
        PushIntegrationModule,
        AiIntegrationModule,
        GcsIntegrationModule,
        GeocodingIntegrationModule,
        SmsIntegrationModule,
        AgencyContextModule,
        TimezoneModule,
        AuthModule,
        HealthModule,
        UsersModule,
        PlacesModule,
        ListsModule,
        JournalModule,
        ConversationsModule,
        RoutesModule,
        WeatherModule,
        NotificationsModule,
        DayPlansModule,
        OfflinePacksModule,
        AdminModule,
        HousekeepingModule,
        GroupsModule,
        AgenciesModule,
    ],
    controllers: [AppController],
    providers: [AppService, { provide: APP_GUARD, useClass: UserThrottlerGuard }],
})
export class AppModule {}
