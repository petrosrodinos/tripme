import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IntegrationCallService } from '@/core/observability/integration-call.service';
import { Integrations } from '@/core/observability/observability.constants';
import { fetchJson } from '@/shared/utils/http/http.utils';
import type { LatLng } from '@/shared/utils/geo/geo.utils';
import type { WeatherForecast } from './interfaces/weather.interfaces';

/** Weather provider adapter (default Open-Meteo, configurable by WEATHER_API_URL). */
@Injectable()
export class WeatherAdapter {
    constructor(
        private readonly calls: IntegrationCallService,
        private readonly config: ConfigService,
    ) {}

    async forecast(point: LatLng): Promise<WeatherForecast> {
        // Coordinates are rounded to ≈1 km before leaving the server (privacy page, §8).
        const params = new URLSearchParams({
            latitude: point.lat.toFixed(2),
            longitude: point.lng.toFixed(2),
            hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,is_day',
            current: 'temperature_2m,weather_code,is_day,precipitation',
            forecast_hours: '48',
            daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
            forecast_days: '7',
            past_hours: '1',
            timezone: 'auto',
            timeformat: 'unixtime',
        });
        const base = this.config.get<string>('WEATHER_API_URL') ?? 'https://api.open-meteo.com/v1/forecast';
        const data = await this.calls.track(Integrations.WEATHER, 'forecast', (signal) => fetchJson(`${base}?${params}`, { signal }), { timeoutMs: 6000 });
        const h = data.hourly ?? {};
        const times: number[] = h.time ?? [];
        const d = data.daily ?? {};
        const offsetS: number = data.utc_offset_seconds ?? 0;
        return {
            timezone: data.timezone,
            utc_offset_seconds: data.utc_offset_seconds ?? 0,
            current: {
                time: new Date((data.current?.time ?? Date.now() / 1000) * 1000).toISOString(),
                temperature_c: data.current?.temperature_2m,
                weather_code: data.current?.weather_code,
                is_day: data.current?.is_day === 1,
                precipitation_mm: data.current?.precipitation ?? null,
            },
            hourly: times.map((t, i) => ({
                time: new Date(t * 1000).toISOString(),
                temperature_c: h.temperature_2m?.[i],
                precipitation_probability: h.precipitation_probability?.[i] ?? null,
                precipitation_mm: h.precipitation?.[i] ?? null,
                weather_code: h.weather_code?.[i],
                is_day: h.is_day?.[i] === 1,
            })),
            daily: ((d.time ?? []) as number[]).map((t, i) => ({
                // Daily times are local midnight as unix seconds; shift by the offset to get the local date.
                date: new Date((t + offsetS) * 1000).toISOString().slice(0, 10),
                weather_code: d.weather_code?.[i],
                temperature_max_c: d.temperature_2m_max?.[i],
                temperature_min_c: d.temperature_2m_min?.[i],
                precipitation_probability_max: d.precipitation_probability_max?.[i] ?? null,
            })),
            attribution: { text: 'Weather data by Open-Meteo.com', url: 'https://open-meteo.com/', license: 'CC BY 4.0' },
            fetched_at: new Date().toISOString(),
        };
    }
}
