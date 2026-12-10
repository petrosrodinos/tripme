import { useState, type FC } from "react";
import { ChevronDown, CloudRain, Sunrise, Sunset, Thermometer } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Overline } from "@/components/ui/overline";
import type { WeatherDay, WeatherForecast } from "@/features/weather/interfaces/weather.interfaces";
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

/** "Today" for the first day, otherwise the short weekday of a local YYYY-MM-DD date. */
const dayLabel = (date: string, index: number) =>
    index === 0 ? "Today" : new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/** Collapsed-by-default 7-day outlook inside the weather popover. */
const WeekForecast: FC<{ days: WeatherDay[]; units: Unit }> = ({ days, units }) => {
    const [open, setOpen] = useState(false);
    const low = Math.min(...days.map((d) => d.temperature_min_c));
    const high = Math.max(...days.map((d) => d.temperature_max_c));
    const span = Math.max(1, high - low);
    const temp = (c: number) => formatTemperature(c, units).replace(/[CF]$/, "");

    return (
        <Collapsible open={open} onOpenChange={setOpen} className="mt-4">
            <CollapsibleTrigger className="flex w-full items-center justify-between rounded-md py-1 text-left">
                <Overline>7-day forecast</Overline>
                <ChevronDown className={`size-4 text-muted-text transition-transform ${open ? "rotate-180" : ""}`} />
            </CollapsibleTrigger>
            <CollapsibleContent>
                <ul className="mt-2 flex flex-col">
                    {days.map((d, i) => {
                        const c = getWeatherCode(d.weather_code, true);
                        const DIcon = c.icon;
                        const left = ((d.temperature_min_c - low) / span) * 100;
                        const width = Math.max(4, ((d.temperature_max_c - d.temperature_min_c) / span) * 100);
                        return (
                            <li key={d.date} className="grid grid-cols-[3rem_1.5rem_2.5rem_2.25rem_1fr_2.25rem] items-center gap-2 py-1 text-sm" title={c.label}>
                                <span className="font-medium">{dayLabel(d.date, i)}</span>
                                <DIcon className="size-[18px]" />
                                <span className="text-xs tabular-nums text-info">
                                    {d.precipitation_probability_max != null && d.precipitation_probability_max >= 20 ? `${d.precipitation_probability_max}%` : ""}
                                </span>
                                <span className="text-right tabular-nums text-muted-text">{temp(d.temperature_min_c)}</span>
                                <span className="relative h-1.5 rounded-full bg-surface-card">
                                    <span className="absolute inset-y-0 rounded-full bg-primary" style={{ left: `${left}%`, width: `${Math.min(width, 100 - left)}%` }} />
                                </span>
                                <span className="font-medium tabular-nums">{temp(d.temperature_max_c)}</span>
                            </li>
                        );
                    })}
                </ul>
            </CollapsibleContent>
        </Collapsible>
    );
};

/** Compact current-conditions chip; opens the next 12 hours, an optional 7-day outlook and today's light times (§3.10). */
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
                {!!forecast.daily?.length && <WeekForecast days={forecast.daily} units={units} />}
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
