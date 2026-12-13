import { formatDate } from "@/lib/format";

/** "12 – 18 May 2026" style range for a trip's YYYY-MM-DD days (calendar days, no time zone shift). */
export const formatTripDates = (startsOn: string, endsOn: string) => {
    const a = new Date(`${startsOn}T12:00:00`);
    const b = new Date(`${endsOn}T12:00:00`);
    if (startsOn === endsOn) return formatDate(a, { day: "numeric", month: "short", year: "numeric" });
    const sameYear = a.getFullYear() === b.getFullYear();
    return `${formatDate(a, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) })} – ${formatDate(b, { day: "numeric", month: "short", year: "numeric" })}`;
};

/** Every YYYY-MM-DD from the first to the last day of a trip. */
export const tripDays = (startsOn: string, endsOn: string): string[] => {
    const out: string[] = [];
    const end = new Date(`${endsOn}T00:00:00Z`).getTime();
    for (let t = new Date(`${startsOn}T00:00:00Z`).getTime(); t <= end && out.length < 60; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
    return out;
};

/** "Day 2 · Wed 13 May" */
export const formatTripDay = (day: string, startsOn: string) => {
    const n = Math.round((new Date(`${day}T00:00:00Z`).getTime() - new Date(`${startsOn}T00:00:00Z`).getTime()) / 86_400_000) + 1;
    return `Day ${n} · ${formatDate(new Date(`${day}T12:00:00`), { weekday: "short", day: "numeric", month: "short" })}`;
};
