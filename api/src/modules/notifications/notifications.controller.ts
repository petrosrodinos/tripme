import { Body, Controller, Delete, Get, Headers, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerHour, PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { NotificationsService } from './notifications.service';
import { DeletePushSubscriptionDto, SavePushSubscriptionDto } from './dto/push-subscription.dto';

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('notifications')
export class NotificationsController {
    constructor(private readonly notifications: NotificationsService) {}

    @Get('config')
    @ApiOperation({ summary: 'Whether push is available, and the VAPID public key to subscribe with' })
    config() {
        return this.notifications.config();
    }

    @Post('subscriptions')
    @PerMinute(20)
    @ApiOperation({ summary: "Save / refresh this device's push subscription and approximate area (≈ 10 km)" })
    save(@CurrentUser('id') userId: string, @Body() dto: SavePushSubscriptionDto, @Headers('user-agent') userAgent?: string) {
        return this.notifications.save(userId, dto, userAgent);
    }

    @Delete('subscriptions')
    @ApiOperation({ summary: "Remove this device's push subscription" })
    remove(@CurrentUser('id') userId: string, @Body() dto: DeletePushSubscriptionDto) {
        return this.notifications.remove(userId, dto);
    }

    @Post('test')
    @PerHour(10)
    @ApiOperation({ summary: 'Send a test notification to all of my devices' })
    test(@CurrentUser('id') userId: string) {
        return this.notifications.sendTest(userId);
    }
}
