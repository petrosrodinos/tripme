import { formatDate } from "@/lib/format";

/** "17:00" today, "Tomorrow 09:30", or "Thu 14 May, 09:30" (in this device's time zone). */
export const formatMeetTime = (iso: string) => {
    const d = new Date(iso);
    const time = formatDate(d, { hour: "2-digit", minute: "2-digit" });
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    if (d.toDateString() === today.toDateString()) return time;
    if (d.toDateString() === tomorrow.toDateString()) return `Tomorrow ${time}`;
    return `${formatDate(d, { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
};
