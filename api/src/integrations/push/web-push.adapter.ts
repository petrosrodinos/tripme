import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import webpush, { WebPushError } from 'web-push';

export interface PushTarget {
    endpoint: string;
    p256dh: string;
    auth: string;
}

export interface PushPayload {
    title: string;
    body: string;
    /** App path opened when the notification is tapped. */
    url?: string;
    /** Same tag replaces an earlier notification instead of stacking. */
    tag?: string;
}

export type PushResult = 'sent' | 'gone' | 'failed';

/** Web Push (VAPID) sender. Disabled when the VAPID keys are not configured. */
@Injectable()
export class WebPushAdapter {
    private readonly logger = new Logger(WebPushAdapter.name);
    readonly publicKey: string | null;

    constructor(config: ConfigService) {
        const publicKey = config.get<string>('VAPID_PUBLIC_KEY');
        const privateKey = config.get<string>('VAPID_PRIVATE_KEY');
        const subject = config.get<string>('VAPID_SUBJECT') ?? 'https://tripme.logiqdev.com';
        this.publicKey = publicKey && privateKey ? publicKey : null;
        if (this.publicKey) webpush.setVapidDetails(subject, publicKey!, privateKey!);
        else this.logger.warn('VAPID keys are not configured: push notifications are disabled');
    }

    get enabled() {
        return !!this.publicKey;
    }

    /** `gone` means the subscription no longer exists and should be deleted. */
    async send(target: PushTarget, payload: PushPayload): Promise<PushResult> {
        if (!this.enabled) return 'failed';
        try {
            await webpush.sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(payload), {
                TTL: 60 * 60,
                urgency: 'normal',
                timeout: 8000,
            });
            return 'sent';
        } catch (e) {
            if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) return 'gone';
            this.logger.warn(`Push failed: ${(e as Error).message}`);
            return 'failed';
        }
    }
}
