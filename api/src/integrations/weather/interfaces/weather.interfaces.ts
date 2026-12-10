export interface WeatherHour {
    time: string; // ISO UTC
    temperature_c: number;
    precipitation_probability: number | null;
    precipitation_mm: number | null;
    weather_code: number;
    is_day: boolean;
}

export interface WeatherDay {
    date: string; // YYYY-MM-DD in the place's local time
    weather_code: number;
    temperature_max_c: number;
    temperature_min_c: number;
    precipitation_probability_max: number | null;
}

export interface WeatherForecast {
    timezone: string;
    utc_offset_seconds: number;
    current: { time: string; temperature_c: number; weather_code: number; is_day: boolean; precipitation_mm: number | null };
    hourly: WeatherHour[];
    /** Next 7 days, today first. */
    daily: WeatherDay[];
    attribution: { text: string; url: string; license: string };
    fetched_at: string;
}
