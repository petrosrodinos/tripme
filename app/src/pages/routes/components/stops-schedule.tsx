import type { FC } from "react";
import { AlertTriangle, CheckCircle2, Flag, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { getTimingIssuesLabel } from "@/config/constants/dropdowns/routes/visit-status.options";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import type { ScheduleResult } from "@/features/routes/interfaces/routes.interfaces";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import type { WeatherForecast } from "@/features/weather/interfaces/weather.interfaces";
import { formatSeconds } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isIndoor, rainLikely, weatherAt } from "../utils/route.utils";
import { DeparturePicker } from "./departure-picker";
import { VisitDurationSelect } from "./visit-duration-select";
import { VisitStatusLine } from "./visit-status";
import { RainWarning, WeatherMini } from "./weather-mini";

interface StopsScheduleProps {
    stops: PlaceSnapshot[];
    schedule: ScheduleResult | undefined;
    loading: boolean;
    error: Error | null;
    onRetry: () => void;
    visitMinutes: Record<string, number>;
    onVisitMinutes: (placeId: string, minutes: number) => void;
    departureAt: string | null;
    onDeparture: (iso: string | null) => void;
    onFix: () => void;
    forecast: WeatherForecast | undefined;
    units: Unit;
    destinationLabel: string;
    onOpen: (placeId: string) => void;
}

/** Departure time, arrival per stop with opening-hours status, issue count and "Fix" (§3.8). */
export const StopsSchedule: FC<StopsScheduleProps> = ({ stops, schedule, loading, error, onRetry, visitMinutes, onVisitMinutes, departureAt, onDeparture, onFix, forecast, units, destinationLabel, onOpen }) => {
    const byId = new Map((schedule?.stops ?? []).map((s) => [s.place_id, s]));
    return (
        <section aria-labelledby="schedule-title" className="mt-5">
            <Overline id="schedule-title">Schedule</Overline>
            <div className="mt-2">
                <DeparturePicker value={departureAt} onChange={onDeparture} />
            </div>

            {schedule && !loading && (
                <div
                    className={cn("mt-3 flex items-center gap-2 rounded-[10px] px-3 py-2 text-sm", schedule.issues ? "bg-warning/10" : "bg-success/10")}
                    role="status"
                    aria-live="polite"
                >
                    {schedule.issues ? <AlertTriangle className="size-4 flex-none text-warning" /> : <CheckCircle2 className="size-4 flex-none text-success" />}
                    <span className="flex-1 font-medium text-ink">{getTimingIssuesLabel(schedule.issues)}</span>
                    {schedule.issues > 0 && (
                        <Button size="sm" onClick={onFix} className="gap-1.5">
                            <Wand2 /> Fix
                        </Button>
                    )}
                </div>
            )}
            {error && (
                <div className="mt-3 flex items-center gap-2 rounded-[10px] bg-error/10 px-3 py-2 text-sm text-ink">
                    <AlertTriangle className="size-4 flex-none text-error" />
                    <span className="flex-1">{error.message}</span>
                    <Button size="sm" variant="ghost" onClick={onRetry}>
                        Retry
                    </Button>
                </div>
            )}

            <ol className="mt-2" aria-label="Stops">
                {stops.map((stop) => {
                    const s = byId.get(stop.place_id);
                    const minutes = s?.visit_minutes ?? visitMinutes[stop.place_id] ?? 30;
                    const w = s ? weatherAt(forecast, s.arrival_at) : null;
                    return (
                        <li key={stop.place_id} className="flex items-start gap-3 border-b border-hairline-soft py-2.5">
                            <div className="w-12 flex-none pt-0.5 text-[15px] font-semibold text-ink tabular-nums">{loading && !s ? <Skeleton className="h-4 w-10" /> : (s?.arrival_local ?? "—")}</div>
                            <div className="min-w-0 flex-1">
                                <button type="button" className="text-left text-base font-semibold leading-snug text-ink hover:text-primary" onClick={() => onOpen(stop.place_id)}>
                                    {stop.name}
                                </button>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                                    {loading && !s ? <Skeleton className="h-3 w-32" /> : s ? <VisitStatusLine check={s.check} message={s.message} /> : null}
                                    {w && <WeatherMini weather={w} units={units} />}
                                </div>
                                {w && rainLikely(w) && !isIndoor(stop.category) && <RainWarning className="mt-0.5" />}
                                {s && (
                                    <div className="caption mt-0.5 text-muted-text tabular-nums">
                                        Leave {s.leave_local}
                                    </div>
                                )}
                            </div>
                            <VisitDurationSelect value={minutes} name={stop.name} onChange={(m) => onVisitMinutes(stop.place_id, m)} />
                        </li>
                    );
                })}
                <li className="flex items-center gap-3 py-2.5">
                    <div className="w-12 flex-none text-[15px] font-semibold text-ink tabular-nums">{schedule && !loading ? schedule.end_local : loading ? <Skeleton className="h-4 w-10" /> : "—"}</div>
                    <Flag className="size-4 flex-none text-primary" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-base text-ink">{destinationLabel}</span>
                    {schedule && <span className="caption flex-none text-muted-text tabular-nums">{formatSeconds(schedule.total_s)} total</span>}
                </li>
            </ol>
            <p className="caption mt-1 text-muted-text">Times are in each place's local time. {forecast && <>Weather: {forecast.attribution.text}</>}</p>
        </section>
    );
};
