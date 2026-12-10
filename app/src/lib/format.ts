import { formatDistanceToNowStrict } from "date-fns";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import type { OpenState } from "@/features/places/interfaces/places.interfaces";

export const formatDistance = (meters: number | null | undefined, units: Unit = "METRIC"): string => {
    if (meters == null || !Number.isFinite(meters)) return "—";
    if (units === "IMPERIAL") {
        const miles = meters / 1609.34;
        return miles < 0.2 ? `${Math.max(10, Math.round((meters * 3.281) / 10) * 10)} ft` : `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi`;
    }
    if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
    return meters < 10000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters / 1000)} km`;
};

export const formatRadius = (meters: number, units: Unit = "METRIC"): string => {
    if (units === "IMPERIAL") return ({ 500: "0.3 mi", 1000: "0.6 mi", 2000: "1.2 mi", 5000: "3 mi", 10000: "6 mi" } as Record<number, string>)[meters] ?? formatDistance(meters, units);
    return meters < 1000 ? `${meters} m` : `${meters / 1000} km`;
};

/** ~80 m per minute walking. */
export const walkingMinutes = (meters: number) => Math.max(1, Math.round(meters / 80));

export const formatMinutes = (minutes: number): string => {
    const m = Math.round(minutes);
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (!h) return `${r} min`;
    return r ? `${h} h ${r} min` : `${h} h`;
};

export const formatSeconds = (seconds: number) => formatMinutes(seconds / 60);

export const formatAgo = (date: string | Date | null | undefined): string => {
    if (!date) return "";
    const d = typeof date === "string" ? new Date(date) : date;
    if (Date.now() - d.getTime() < 60_000) return "just now";
    return `${formatDistanceToNowStrict(d)} ago`;
};

export const formatTemperature = (celsius: number | null | undefined, units: Unit = "METRIC") => {
    if (celsius == null) return "—";
    return units === "IMPERIAL" ? `${Math.round((celsius * 9) / 5 + 32)}°F` : `${Math.round(celsius)}°C`;
};

export const formatCount = (n: number | null | undefined) => {
    if (n == null) return "";
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, "")}k`;
    return String(n);
};

export type StatusTone = "open" | "soon" | "closed" | "unknown";

/** "Open · Closes 20:00" style status, always text + tone (never colour alone). */
export const openStatus = (state: OpenState | null | undefined): { tone: StatusTone; label: string; detail: string } => {
    if (!state || state.open_now == null) return { tone: "unknown", label: "Hours unknown", detail: "" };
    if (state.open_now) {
        if (state.closes_soon) return { tone: "soon", label: "Closes soon", detail: state.closes_at ? `Closes ${state.closes_at}` : "" };
        return { tone: "open", label: "Open", detail: state.closes_at ? `Closes ${state.closes_at}` : "Open 24 hours" };
    }
    return { tone: "closed", label: "Closed", detail: state.opens_at ? `Opens ${state.opens_at}` : "" };
};

export const STATUS_TONE_CLASS: Record<StatusTone, string> = {
    open: "text-success",
    soon: "text-warning",
    closed: "text-error",
    unknown: "text-muted-text",
};

/** Local HH:mm for an ISO time shifted to a place's UTC offset. */
export const formatLocalTime = (iso: string, offsetMinutes: number | null | undefined) => {
    const d = new Date(new Date(iso).getTime() + (offsetMinutes ?? -new Date().getTimezoneOffset()) * 60_000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};

export const formatDate = (date: string | Date, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
    new Intl.DateTimeFormat(undefined, opts).format(typeof date === "string" ? new Date(date) : date);
