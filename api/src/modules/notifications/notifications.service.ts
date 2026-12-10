import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { WebPushAdapter, type PushPayload } from '@/integrations/push/web-push.adapter';
import { Limits } from '@/shared/config/limits/limits.config';
import { gridCenter } from '@/shared/utils/geo/geo.utils';
import type { DeletePushSubscriptionDto, SavePushSubscriptionDto } from './dto/push-subscription.dto';

/** Device push subscriptions (Web Push) and sending to them. */
@Injectable()
export class NotificationsService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly push: WebPushAdapter,
    ) {}

    config() {
        return { enabled: this.push.enabled, public_key: this.push.publicKey };
    }

    /** Creates or refreshes this device's subscription; the position is kept only as the weather grid cell centre. */
    async save(userId: string, dto: SavePushSubscriptionDto, userAgent?: string) {
        const area = dto.lat != null && dto.lng != null ? gridCenter({ lat: dto.lat, lng: dto.lng }, Limits.weather.gridCellMeters) : null;
        const areaData = area ? { area_lat: area.lat, area_lng: area.lng, area_updated_at: new Date() } : {};
        await this.prisma.pushSubscription.upsert({
            where: { endpoint: dto.endpoint },
            create: { user_uuid: userId, endpoint: dto.endpoint, p256dh: dto.keys.p256dh, auth: dto.keys.auth, user_agent: userAgent?.slice(0, 300), ...areaData },
            // A browser re-subscribing after a sign-in as someone else moves the endpoint to the new user.
            update: { user_uuid: userId, p256dh: dto.keys.p256dh, auth: dto.keys.auth, user_agent: userAgent?.slice(0, 300), ...areaData },
        });
        return { subscribed: true };
    }

    async remove(userId: string, dto: DeletePushSubscriptionDto) {
        await this.prisma.pushSubscription.deleteMany({ where: { user_uuid: userId, endpoint: dto.endpoint } });
        return { subscribed: false };
    }

    /** Test notification to every device of the user. */
    async sendTest(userId: string) {
        const subs = await this.prisma.pushSubscription.findMany({ where: { user_uuid: userId } });
        let sent = 0;
        for (const s of subs) {
            if ((await this.sendTo(s, { title: 'TripMe notifications are on', body: "You'll get a heads-up here when rain is about to start near you.", url: '/explore', tag: 'test' })) === 'sent')
                sent++;
        }
        return { devices: subs.length, sent };
    }

    /** Sends one notification; deletes the subscription when the push service says it is gone. */
    async sendTo(sub: { id: string; endpoint: string; p256dh: string; auth: string }, payload: PushPayload) {
        const result = await this.push.send(sub, payload);
        if (result === 'gone') await this.prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        return result;
    }
}
