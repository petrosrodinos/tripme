import { formatDate } from "@/lib/format";

/** "12 – 18 May 2026" style range for a trip's YYYY-MM-DD days (calendar days, no time zone shift). */
export const formatTripDates = (startsOn: string, endsOn: string) => {
    const a = new Date(`${startsOn}T12:00:00`);
    const b = new Date(`${endsOn}T12:00:00`);
    if (startsOn === endsOn) return formatDate(a, { day: "numeric", month: "short", year: "numeric" });
    const sameYear = a.getFullYear() === b.getFullYear();
    return `${formatDate(a, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) })} – ${formatDate(b, { day: "numeric", month: "short", year: "numeric" })}`;
};
