import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun, type LucideIcon } from "lucide-react";

/** WMO weather codes (Open-Meteo) → label + icon. */
export const WeatherCodeOptions: { codes: number[]; label: string; icon: LucideIcon; nightIcon?: LucideIcon }[] = [
    { codes: [0], label: "Clear", icon: Sun, nightIcon: Moon },
    { codes: [1, 2], label: "Partly cloudy", icon: CloudSun, nightIcon: CloudMoon },
    { codes: [3], label: "Cloudy", icon: Cloud },
    { codes: [45, 48], label: "Fog", icon: CloudFog },
    { codes: [51, 53, 55, 56, 57], label: "Drizzle", icon: CloudDrizzle },
    { codes: [61, 63, 65, 66, 67, 80, 81, 82], label: "Rain", icon: CloudRain },
    { codes: [71, 73, 75, 77, 85, 86], label: "Snow", icon: CloudSnow },
    { codes: [95, 96, 99], label: "Thunderstorm", icon: CloudLightning },
];

export const getWeatherCode = (code: number, isDay = true) => {
    const o = WeatherCodeOptions.find((x) => x.codes.includes(code)) ?? WeatherCodeOptions[2];
    return { label: o.label, icon: !isDay && o.nightIcon ? o.nightIcon : o.icon };
};
