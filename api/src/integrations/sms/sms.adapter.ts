import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type SmsResult = 'sent' | 'failed' | 'disabled';

/**
 * SMS sender (Twilio REST API) for announcements to travellers without push (§12.10). Disabled when
 * TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM are not all set.
 */
@Injectable()
export class SmsAdapter {
    private readonly logger = new Logger(SmsAdapter.name);
    private readonly sid?: string;
    private readonly token?: string;
    private readonly from?: string;

    constructor(config: ConfigService) {
        this.sid = config.get<string>('TWILIO_ACCOUNT_SID') || undefined;
        this.token = config.get<string>('TWILIO_AUTH_TOKEN') || undefined;
        this.from = config.get<string>('TWILIO_FROM') || undefined;
        if (!this.enabled) this.logger.warn('Twilio is not configured: SMS fallback is disabled');
    }

    get enabled() {
        return !!(this.sid && this.token && this.from);
    }

    /** `to` in E.164 (+3069…). */
    async send(to: string, body: string): Promise<SmsResult> {
        if (!this.enabled) return 'disabled';
        try {
            const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${this.sid}/Messages.json`, {
                method: 'POST',
                headers: { Authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({ To: to, From: this.from!, Body: body.slice(0, 640) }),
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) {
                this.logger.warn(`SMS failed: HTTP ${res.status}`);
                return 'failed';
            }
            return 'sent';
        } catch (e) {
            this.logger.warn(`SMS failed: ${(e as Error).message}`);
            return 'failed';
        }
    }
}

@Global()
@Module({ providers: [SmsAdapter], exports: [SmsAdapter] })
export class SmsIntegrationModule {}
