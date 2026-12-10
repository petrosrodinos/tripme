import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { WebPushAdapter } from '@/integrations/push/web-push.adapter';
import type { WeatherForecast } from '@/integrations/weather/interfaces/weather.interfaces';
import { RAIN_PROBABILITY_THRESHOLD, WeatherService } from '@/modules/weather/weather.service';
import { Limits } from '@/shared/config/limits/limits.config';
import { gridKey } from '@/shared/utils/geo/geo.utils';
import { NotificationsService } from './notifications.service';

const { lookaheadMinutes, cooldownMs, areaMaxAgeMs, quietBeforeHour, quietFromHour } = Limits.rainAlerts;

/**
 * Rain alerts: every 15 minutes, for each ≈ 10 km area with recently active subscribers who turned the
 * alert on, checks the (shared, cached) forecast and pushes one heads-up when rain is about to start.
 */
@Injectable()
export class RainAlertsService {
    private readonly logger = new Logger(RainAlertsService.name);
    private running = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly push: WebPushAdapter,
        private readonly weather: WeatherService,
        private readonly notifications: NotificationsService,
    ) {}

    @Cron('0 */15 * * * *')
    async run() {
        if (!this.push.enabled || this.running) return;
        this.running = true;
        try {
            await this.check();
        } catch (e) {
            this.logger.warn(`Rain alert check failed: ${(e as Error).message}`);
        } finally {
            this.running = false;
        }
    }

    async check(now = new Date()) {
        const subs = await this.prisma.pushSubscription.findMany({
            where: {
                area_lat: { not: null },
                area_lng: { not: null },
                area_updated_at: { gt: new Date(now.getTime() - areaMaxAgeMs) },
                OR: [{ last_rain_alert_at: null }, { last_rain_alert_at: { lt: new Date(now.getTime() - cooldownMs) } }],
                user: { preference: { rain_alerts: true } },
            },
        });
        const byArea = new Map<string, typeof subs>();
        for (const s of subs) {
            const key = gridKey({ lat: s.area_lat!, lng: s.area_lng! }, Limits.weather.gridCellMeters);
            byArea.set(key, [...(byArea.get(key) ?? []), s]);
        }

        let sent = 0;
        for (const group of byArea.values()) {
            const first = group[0];
            const forecast = await this.weather.forecast({ lat: first.area_lat!, lng: first.area_lng! }).catch(() => null);
            const rain = forecast && this.upcomingRain(forecast, now);
            if (!rain) continue;
            for (const s of group) {
                // Claim before sending so overlapping runs / instances never double-notify.
                const claimed = await this.prisma.pushSubscription.updateMany({
                    where: { id: s.id, OR: [{ last_rain_alert_at: null }, { last_rain_alert_at: { lt: new Date(now.getTime() - cooldownMs) } }] },
                    data: { last_rain_alert_at: now },
                });
                if (!claimed.count) continue;
                const result = await this.notifications.sendTo(s, {
                    title: 'Rain on the way',
                    body: `Rain is likely near you ${rain.at ? `around ${rain.at}` : 'soon'} (${rain.probability}% chance). Indoor places are shown first in Explore.`,
                    url: '/explore',
                    tag: 'rain',
                });
                if (result === 'sent') sent++;
            }
        }
        if (sent) this.logger.log(`Rain alerts sent: ${sent} (${byArea.size} area(s) checked)`);
    }

    /** Rain starting within the look-ahead window while it is not raining yet, outside quiet hours. */
    upcomingRain(f: WeatherForecast, now: Date): { at: string | null; probability: number } | null {
        const offsetMs = f.utc_offset_seconds * 1000;
        const localHour = new Date(now.getTime() + offsetMs).getUTCHours();
        if (localHour < quietBeforeHour || localHour >= quietFromHour) return null;
        if ((f.current.precipitation_mm ?? 0) > 0.1) return null;
        const until = now.getTime() + lookaheadMinutes * 60_000;
        const hour = f.hourly.find((h) => {
            const t = new Date(h.time).getTime();
            return t > now.getTime() - 30 * 60_000 && t <= until && (h.precipitation_probability ?? 0) >= RAIN_PROBABILITY_THRESHOLD;
        });
        if (!hour) return null;
        // The current hour's forecast: no clock time, just "soon".
        if (new Date(hour.time).getTime() <= now.getTime()) return { at: null, probability: hour.precipitation_probability ?? RAIN_PROBABILITY_THRESHOLD };
        const local = new Date(new Date(hour.time).getTime() + offsetMs);
        const at = `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
        return { at, probability: hour.precipitation_probability ?? RAIN_PROBABILITY_THRESHOLD };
    }
}
