import type { FC } from "react";
import { CloudRain } from "lucide-react";
import { getWeatherCode } from "@/config/constants/dropdowns/weather/weather-code.options";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import { formatTemperature } from "@/lib/format";
import { cn } from "@/lib/utils";

interface WeatherMiniProps {
    weather: { temperature_c: number; weather_code: number; is_day?: boolean } | null | undefined;
    units: Unit;
    className?: string;
}

/** Forecast at a stop's planned time: icon + temperature (§3.10). */
export const WeatherMini: FC<WeatherMiniProps> = ({ weather, units, className }) => {
    if (!weather) return null;
    const w = getWeatherCode(weather.weather_code, weather.is_day ?? true);
    const Icon = w.icon;
    return (
        <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium text-muted-text tabular-nums", className)} title={w.label}>
            <Icon className="size-3.5" aria-hidden />
            <span className="sr-only">{w.label}, </span>
            {formatTemperature(weather.temperature_c, units)}
        </span>
    );
};

/** Warning for an outdoor stop during likely rain. */
export const RainWarning: FC<{ className?: string }> = ({ className }) => (
    <span className={cn("inline-flex items-center gap-1 text-[13px] font-medium text-info", className)}>
        <CloudRain className="size-3.5" aria-hidden /> Rain likely · outdoor stop
    </span>
);
