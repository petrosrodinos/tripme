import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import type { PushPayload } from '@/integrations/push/web-push.adapter';
import { SmsAdapter } from '@/integrations/sms/sms.adapter';
import { NotificationsService } from '@/modules/notifications/notifications.service';

/** Push (and SMS) to the people on a trip. */
@Injectable()
export class TripNotifyService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly notifications: NotificationsService,
        private readonly sms: SmsAdapter,
    ) {}

    get smsEnabled() {
        return this.sms.enabled;
    }

    /** Sends to every device of each user; returns who got it on at least one device. */
    async push(userIds: string[], payload: PushPayload): Promise<Set<string>> {
        const reached = new Set<string>();
        if (!userIds.length) return reached;
        const subs = await this.prisma.pushSubscription.findMany({ where: { user_uuid: { in: userIds } } });
        await Promise.all(
            subs.map(async (s) => {
                if ((await this.notifications.sendTo(s, payload)) === 'sent') reached.add(s.user_uuid);
            }),
        );
        return reached;
    }

    /** Text messages to those of the users who have a phone; returns how many were sent. */
    async text(userIds: string[], body: string): Promise<number> {
        if (!userIds.length || !this.sms.enabled) return 0;
        const users = await this.prisma.user.findMany({ where: { id: { in: userIds }, phone: { not: null } }, select: { phone: true } });
        let sent = 0;
        for (const u of users) if ((await this.sms.send(u.phone!, body)) === 'sent') sent++;
        return sent;
    }
}
