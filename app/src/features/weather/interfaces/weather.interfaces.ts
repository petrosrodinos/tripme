export interface WeatherHour {
    time: string;
    temperature_c: number;
    precipitation_probability: number | null;
    precipitation_mm: number | null;
    weather_code: number;
    is_day: boolean;
}

export interface WeatherAlert {
    type: "rain" | "heat";
    from: string;
    message: string;
}

export interface WeatherForecast {
    timezone: string;
    utc_offset_seconds: number;
    current: { time: string; temperature_c: number; weather_code: number; is_day: boolean; precipitation_mm: number | null };
    hourly: WeatherHour[];
    attribution: { text: string; url: string; license: string };
    fetched_at: string;
    alerts: WeatherAlert[];
}
