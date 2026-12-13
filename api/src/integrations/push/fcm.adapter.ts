import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleAuth } from 'google-auth-library';
import type { PushPayload, PushResult } from './web-push.adapter';

interface ServiceAccount {
    project_id: string;
    client_email: string;
    private_key: string;
}

/**
 * Firebase Cloud Messaging (HTTP v1) sender for the native iOS and Android apps (spec §12.3).
 * FCM delivers to Android directly and to iOS through APNs (the APNs key is uploaded in the Firebase console).
 * Disabled unless FIREBASE_SERVICE_ACCOUNT holds the service account JSON (raw or base64).
 */
@Injectable()
export class FcmAdapter {
    private readonly logger = new Logger(FcmAdapter.name);
    private readonly account: ServiceAccount | null;
    private readonly auth: GoogleAuth | null;

    constructor(config: ConfigService) {
        this.account = FcmAdapter.parse(config.get<string>('FIREBASE_SERVICE_ACCOUNT'));
        this.auth = this.account
            ? new GoogleAuth({ credentials: { client_email: this.account.client_email, private_key: this.account.private_key }, scopes: ['https://www.googleapis.com/auth/firebase.messaging'] })
            : null;
        if (!this.account) this.logger.warn('FIREBASE_SERVICE_ACCOUNT is not configured: native push is disabled');
    }

    static parse(raw?: string): ServiceAccount | null {
        if (!raw?.trim()) return null;
        try {
            const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
            const json = JSON.parse(text) as Partial<ServiceAccount>;
            return json.project_id && json.client_email && json.private_key ? (json as ServiceAccount) : null;
        } catch {
            return null;
        }
    }

    get enabled() {
        return !!this.auth;
    }

    /** `gone` means the device token is no longer valid and should be deleted. */
    async send(token: string, payload: PushPayload): Promise<PushResult> {
        if (!this.auth || !this.account) return 'failed';
        try {
            const client = await this.auth.getClient();
            const { token: bearer } = await client.getAccessToken();
            const data: Record<string, string> = { url: payload.url ?? '/', ...(payload.tag ? { tag: payload.tag } : {}) };
            const res = await fetch(`https://fcm.googleapis.com/v1/projects/${this.account.project_id}/messages:send`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(8000),
                body: JSON.stringify({
                    message: {
                        token,
                        notification: { title: payload.title, body: payload.body },
                        data,
                        android: { priority: 'high', ttl: '3600s', notification: { ...(payload.tag ? { tag: payload.tag } : {}) } },
                        apns: { headers: { 'apns-expiration': String(Math.floor(Date.now() / 1000) + 3600), ...(payload.tag ? { 'apns-collapse-id': payload.tag.slice(0, 64) } : {}) } },
                    },
                }),
            });
            if (res.ok) return 'sent';
            const body = (await res.json().catch(() => ({}))) as { error?: { status?: string; details?: { errorCode?: string }[] } };
            const code = body.error?.details?.find((d) => d.errorCode)?.errorCode ?? body.error?.status;
            if (res.status === 404 || code === 'UNREGISTERED' || (res.status === 400 && code === 'INVALID_ARGUMENT')) return 'gone';
            this.logger.warn(`FCM push failed: ${res.status} ${code ?? ''}`);
            return 'failed';
        } catch (e) {
            this.logger.warn(`FCM push failed: ${(e as Error).message}`);
            return 'failed';
        }
    }
}
