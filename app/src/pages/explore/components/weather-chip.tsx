import type { FC } from "react";
import { CloudRain, Sunrise, Sunset, Thermometer } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Overline } from "@/components/ui/overline";
import type { WeatherForecast } from "@/features/weather/interfaces/weather.interfaces";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import { getWeatherCode } from "@/config/constants/dropdowns/weather/weather-code.options";
import { formatLocalTime, formatTemperature } from "@/lib/format";
import { sunTimes } from "@/lib/sun";
import type { Unit } from "@/features/users/interfaces/users.interfaces";

interface WeatherChipProps {
    forecast: WeatherForecast | undefined;
    loading: boolean;
    point: LatLng | null;
    units: Unit;
}

const localTime = (d: Date | null, offsetMinutes: number) => (d ? formatLocalTime(d.toISOString(), offsetMinutes) : "—");

/** Compact current-conditions chip; opens the next 12 hours and today's light times (§3.10). */
export const WeatherChip: FC<WeatherChipProps> = ({ forecast, loading, point, units }) => {
    if (loading && !forecast) return <Skeleton className="h-9 w-40 rounded-full" />;
    if (!forecast || !point) return null;
    const offset = forecast.utc_offset_seconds / 60;
    const current = getWeatherCode(forecast.current.weather_code, forecast.current.is_day);
    const Icon = current.icon;
    const sun = sunTimes(point);
    const now = Date.now();
    const next = forecast.hourly.filter((h) => new Date(h.time).getTime() >= now - 3600_000).slice(0, 12);

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={`Weather: ${current.label}, ${formatTemperature(forecast.current.temperature_c, units)}. Sunset ${localTime(sun.sunset, offset)}. Show forecast`}
                    className="pointer-events-auto inline-flex h-9 items-center gap-2 self-start rounded-full bg-surface-raised px-3 text-sm font-medium text-ink shadow-raised"
                >
                    <Icon className="size-[18px]" />
                    <span className="tabular-nums">{formatTemperature(forecast.current.temperature_c, units)}</span>
                    <span className="text-muted-text">·</span>
                    <span className="tabular-nums text-body">Sunset {localTime(sun.sunset, offset)}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(340px,calc(100vw-32px))] rounded-lg border-hairline bg-surface-raised p-4 text-ink shadow-dialog">
                <div className="flex items-center gap-3">
                    <Icon className="size-8 text-primary" />
                    <div>
                        <div className="title-md tabular-nums">{formatTemperature(forecast.current.temperature_c, units)}</div>
                        <div className="text-sm text-muted-text">{current.label}</div>
                    </div>
                </div>
                <Overline className="mt-4">Next 12 hours</Overline>
                <div className="no-scrollbar -mx-4 mt-2 flex gap-1 overflow-x-auto px-4">
                    {next.map((h) => {
                        const c = getWeatherCode(h.weather_code, h.is_day);
                        const HIcon = c.icon;
                        return (
                            <div key={h.time} className="flex w-12 flex-none flex-col items-center gap-1 rounded-md py-1.5 text-xs" title={c.label}>
                                <span className="tabular-nums text-muted-text">{formatLocalTime(h.time, offset)}</span>
                                <HIcon className="size-[18px]" />
                                <span className="font-medium tabular-nums">{formatTemperature(h.temperature_c, units).replace(/[CF]$/, "")}</span>
                                {h.precipitation_probability != null && h.precipitation_probability >= 20 && (
                                    <span className="tabular-nums text-info">{h.precipitation_probability}%</span>
                                )}
                            </div>
                        );
                    })}
                </div>
                <Overline className="mt-4">Today's light</Overline>
                <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
                    <div className="flex items-center gap-2"><Sunrise className="size-4 text-muted-text" /> Sunrise <b className="ml-auto font-medium tabular-nums">{localTime(sun.sunrise, offset)}</b></div>
                    <div className="flex items-center gap-2"><Sunset className="size-4 text-muted-text" /> Sunset <b className="ml-auto font-medium tabular-nums">{localTime(sun.sunset, offset)}</b></div>
                    <div className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-[#e8a33d]" /> Golden hour <b className="ml-auto font-medium tabular-nums">{localTime(sun.goldenHourStart, offset)}</b></div>
                    <div className="flex items-center gap-2"><span className="size-2.5 rounded-full bg-[#4a6fa5]" /> Blue hour <b className="ml-auto font-medium tabular-nums">{localTime(sun.blueHourStart, offset)}–{localTime(sun.blueHourEnd, offset)}</b></div>
                </div>
                <a href={forecast.attribution.url} target="_blank" rel="noreferrer" className="mt-4 block caption text-muted-text hover:underline">
                    {forecast.attribution.text} · {forecast.attribution.license}
                </a>
            </PopoverContent>
        </Popover>
    );
};

/** Rain / heat banner with the "Indoor only" quick filter (§3.10). */
export const WeatherBanner: FC<{ forecast: WeatherForecast | undefined; indoorOnly: boolean; onToggleIndoor: () => void }> = ({ forecast, indoorOnly, onToggleIndoor }) => {
    const alert = forecast?.alerts[0];
    if (!alert) return null;
    const Icon = alert.type === "rain" ? CloudRain : Thermometer;
    return (
        <div role="status" className="pointer-events-auto flex items-center gap-2.5 rounded-md bg-surface-raised py-1.5 pl-3 pr-1.5 text-sm text-ink shadow-raised md:max-w-[420px]">
            <Icon className="size-[18px] flex-none text-info" />
            <span className="flex-1">
                {alert.type === "rain" ? "Rain" : "Very hot"}
                {new Date(alert.from).getTime() > Date.now() ? ` from ${formatLocalTime(alert.from, forecast!.utc_offset_seconds / 60)}` : " now"} — indoor places first
            </span>
            <button
                type="button"
                aria-pressed={indoorOnly}
                onClick={onToggleIndoor}
                className={indoorOnly ? "h-8 rounded-full bg-ink px-3 text-sm font-medium text-canvas" : "h-8 rounded-full bg-surface-card px-3 text-sm font-medium text-ink"}
            >
                Indoor only
            </button>
        </div>
    );
};
