import type { JournalEntry } from "@/features/journal/interfaces/journal.interfaces";
import { formatDate } from "@/lib/format";

export interface JournalCityGroup {
    key: string;
    label: string | null;
    entries: JournalEntry[];
}

export interface JournalDayGroup {
    day: string;
    label: string;
    cities: JournalCityGroup[];
}

/** Local calendar day (YYYY-MM-DD) of an ISO time. */
export const localDay = (iso: string | Date) => {
    const d = typeof iso === "string" ? new Date(iso) : iso;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const todayInput = () => localDay(new Date());

export const dayLabel = (day: string) => {
    const today = localDay(new Date());
    const yesterday = localDay(new Date(Date.now() - 86_400_000));
    if (day === today) return "Today";
    if (day === yesterday) return "Yesterday";
    const [y, m, d] = day.split("-").map(Number);
    return formatDate(new Date(y, m - 1, d), { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};

/** Timeline groups: by visit day (newest first), then by city in visit order. */
export const groupJournal = (entries: JournalEntry[]): JournalDayGroup[] => {
    const days = new Map<string, JournalDayGroup>();
    for (const e of entries) {
        const day = e.visited_at ? localDay(e.visited_at) : "unknown";
        let group = days.get(day);
        if (!group) {
            group = { day, label: day === "unknown" ? "Date unknown" : dayLabel(day), cities: [] };
            days.set(day, group);
        }
        const label = e.city ? [e.city, e.country].filter(Boolean).join(", ") : e.country;
        const key = label ?? "";
        const last = group.cities[group.cities.length - 1];
        if (last && last.key === key) last.entries.push(e);
        else group.cities.push({ key, label, entries: [e] });
    }
    return [...days.values()];
};

/** "8 – 12 Dec 2026" style range for recap headers. */
export const formatDateRange = (from: string | null, to: string | null) => {
    if (!from && !to) return "";
    if (!from || !to || localDay(from) === localDay(to)) return formatDate((from ?? to)!, { day: "numeric", month: "long", year: "numeric" });
    return `${formatDate(from, { day: "numeric", month: "short", year: "numeric" })} – ${formatDate(to, { day: "numeric", month: "short", year: "numeric" })}`;
};
