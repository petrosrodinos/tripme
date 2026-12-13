import { useEffect, useMemo, useState, type FC } from "react";
import { BedDouble, Bus, CloudSun, Coffee, Landmark, MapPin, Navigation, Users, Utensils } from "lucide-react";
import type { ItineraryItem, ItineraryKind } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import type { MyTrip } from "@/features/my-trips/interfaces/my-trips.interfaces";
import { localToday } from "@/features/my-trips/utils/trip-day";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { tripDays } from "@/pages/agency/utils/trip-dates";

const KIND_ICON: Record<ItineraryKind, typeof Landmark> = { STOP: Landmark, MEETING: Users, MEAL: Utensils, HOTEL: BedDouble, TRANSFER: Bus, FREE_TIME: Coffee };

const dayChip = (day: string) => formatDate(new Date(`${day}T12:00:00`), { weekday: "short", day: "numeric" });

/** The trip day by day: chips for each day (today first selected), then that day's plan. */
export const DayPlan: FC<{ trip: MyTrip }> = ({ trip }) => {
    const days = useMemo(() => tripDays(trip.starts_on, trip.ends_on), [trip.starts_on, trip.ends_on]);
    const today = localToday();
    const [day, setDay] = useState(() => (days.includes(today) ? today : trip.status === "past" ? days[days.length - 1] : days[0]));
    useEffect(() => {
        if (!days.includes(day)) setDay(days[0]);
    }, [days, day]);
    const items = trip.itinerary.filter((i) => i.day === day);
    const now = new Date();
    const nowHm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const nextId = day === today ? items.find((i) => (i.end_time ?? i.start_time ?? "99:99") >= nowHm)?.id : undefined;

    return (
        <div>
            <div className="-mx-4 no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2 md:-mx-6 md:px-6" role="tablist" aria-label="Trip days">
                {days.map((d, n) => (
                    <button
                        key={d}
                        type="button"
                        role="tab"
                        aria-selected={d === day}
                        onClick={() => setDay(d)}
                        className={cn("flex flex-none flex-col items-center rounded-xl px-3 py-1.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-primary", d === day ? "bg-primary text-primary-foreground" : "bg-surface-card")}
                    >
                        <span className="font-semibold">{d === today ? "Today" : `Day ${n + 1}`}</span>
                        <span className={d === day ? "opacity-90" : "text-muted-text"}>{dayChip(d)}</span>
                    </button>
                ))}
            </div>
            {items.length ? (
                <ol className="mt-2 flex flex-col">
                    {items.map((i) => (
                        <PlanItem key={i.id} item={i} next={i.id === nextId} />
                    ))}
                </ol>
            ) : (
                <p className="mt-2 rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">Nothing planned{day === today ? " today" : ""} — free to explore.</p>
            )}
        </div>
    );
};

const PlanItem: FC<{ item: ItineraryItem; next: boolean }> = ({ item: i, next }) => {
    const Icon = KIND_ICON[i.kind];
    const maps = i.lat != null && i.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${i.lat},${i.lng}` : null;
    return (
        <li className="relative flex gap-3 pb-4 last:pb-0">
            <div className="flex w-12 flex-none flex-col items-end pt-0.5 text-[14px] tabular-nums">
                <span className="font-semibold">{i.start_time ?? ""}</span>
                {i.end_time && <span className="text-[12px] text-muted-text">{i.end_time}</span>}
            </div>
            <span className={cn("mt-0.5 grid size-8 flex-none place-items-center rounded-full", next ? "bg-primary text-primary-foreground" : "bg-surface-card")}>
                <Icon className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="font-semibold">
                    {i.title}
                    {next && <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-primary">Next</span>}
                </div>
                {(i.place_name || i.address) && (
                    <div className="flex items-center gap-1 text-[13px] text-muted-text">
                        <MapPin className="size-3 flex-none" /> <span className="truncate">{[i.place_name, i.address].filter(Boolean).join(", ")}</span>
                    </div>
                )}
                {i.outdoor && (
                    <div className="flex items-center gap-1 text-[13px] text-muted-text">
                        <CloudSun className="size-3" /> Outdoors
                    </div>
                )}
                {i.notes && <p className="mt-1 whitespace-pre-wrap text-[14px]">{i.notes}</p>}
                {maps && (
                    <a href={maps} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[13px] font-medium text-primary hover:underline">
                        <Navigation className="size-3" /> Directions
                    </a>
                )}
            </div>
        </li>
    );
};
