import { Injectable } from '@nestjs/common';
import { UsageService } from '@/core/observability/usage.service';
import { UsageMetrics } from '@/core/observability/observability.constants';
import { WeatherAdapter } from '@/integrations/weather/weather.adapter';
import type { WeatherForecast, WeatherHour } from '@/integrations/weather/interfaces/weather.interfaces';
import { Limits } from '@/shared/config/limits/limits.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { gridCenter, gridKey, type LatLng } from '@/shared/utils/geo/geo.utils';

export const RAIN_PROBABILITY_THRESHOLD = 60;
export const HEAT_THRESHOLD_C = 35;

export interface WeatherAlert {
    type: 'rain' | 'heat';
    from: string;
    message: string;
}

/** Forecast cached per ≈ 10 km cell for 30 min, shared by all users (§3.10). */
@Injectable()
export class WeatherService {
    constructor(
        private readonly adapter: WeatherAdapter,
        private readonly cache: CacheService,
        private readonly usage: UsageService,
    ) {}

    async forecast(point: LatLng): Promise<WeatherForecast> {
        const cell = Limits.weather.gridCellMeters;
        this.usage.increment(UsageMetrics.WEATHER_REQUESTS);
        return this.cache.wrap(
            `weather:v2:${gridKey(point, cell)}`,
            Limits.weather.cacheTtlMs,
            () => this.adapter.forecast(gridCenter(point, cell)),
            () => this.usage.increment(UsageMetrics.WEATHER_CACHE_HIT),
        );
    }

    /** Rain (≥ 60 % within 3 h) or heat (≥ 35 °C) alerts, with indoor boost hint. */
    alerts(f: WeatherForecast, now = new Date()): WeatherAlert[] {
        const soon = f.hourly.filter((h) => {
            const t = new Date(h.time).getTime();
            return t >= now.getTime() - 3600_000 && t <= now.getTime() + 3 * 3600_000;
        });
        const out: WeatherAlert[] = [];
        const rain = soon.find((h) => (h.precipitation_probability ?? 0) >= RAIN_PROBABILITY_THRESHOLD);
        if (rain) out.push({ type: 'rain', from: rain.time, message: 'Rain likely — indoor places first' });
        const heat = soon.find((h) => h.temperature_c >= HEAT_THRESHOLD_C);
        if (heat) out.push({ type: 'heat', from: heat.time, message: 'Very hot — indoor places first' });
        return out;
    }

    hourAt(f: WeatherForecast, at: Date): WeatherHour | null {
        let best: WeatherHour | null = null;
        let bestDiff = Infinity;
        for (const h of f.hourly) {
            const d = Math.abs(new Date(h.time).getTime() - at.getTime());
            if (d < bestDiff) {
                best = h;
                bestDiff = d;
            }
        }
        return bestDiff <= 90 * 60_000 ? best : null;
    }
}
