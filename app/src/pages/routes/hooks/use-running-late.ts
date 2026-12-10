import { useEffect, useMemo, useRef, useState } from "react";
import { useRouteSchedule, useScheduleFix } from "@/features/routes/hooks/use-routes";
import { ScheduleFixTypes, VisitStatuses, type ComputeRouteInput, type RouteStop, type ScheduledStop, type Waypoint } from "@/features/routes/interfaces/routes.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import { useLocationStore } from "@/stores/location";
import { cleanStop } from "../utils/route.utils";

/** Re-check ETAs from the live position at most this often. */
const RECHECK_MS = 60_000;
/** Ignore small slips against the plan. */
const LATE_THRESHOLD_MIN = 5;
const CLOSING_STATUSES = new Set<string>([VisitStatuses.CLOSED, VisitStatuses.CLOSES_DURING]);

export interface LateNotice {
    placeId: string;
    name: string;
    /** Minutes behind the planned arrival. */
    lateMinutes: number;
    live: ScheduledStop;
}

interface RunningLateOptions {
    /** Live location on and the user is following the route / plan. */
    enabled: boolean;
    stops: RouteStop[];
    /** Stops already passed on the route (place ids). */
    passedIds: Set<string>;
    destination: Waypoint | null;
    mode: TravelMode;
    lang: string;
    /** The schedule the user is following (planned arrivals). */
    planned: ScheduledStop[] | undefined;
}

/**
 * Running late (§3.8): ETAs for the remaining stops are re-requested from the live position about once
 * a minute; when the user is behind the plan and a later stop will be closed (or closes during the
 * visit) on arrival, a notice is returned along with a "Reorder" proposal when the Fix finds one.
 */
export const useRunningLate = ({ enabled, stops, passedIds, destination, mode, lang, planned }: RunningLateOptions) => {
    const [snapshot, setSnapshot] = useState<{ lat: number; lng: number; at: string } | null>(null);
    const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());

    // A fresh position snapshot at most once a minute; pausing (e.g. while the plan re-checks) doesn't reset the clock.
    const lastTake = useRef(0);
    useEffect(() => {
        if (!enabled) return;
        const take = () => {
            if (document.hidden || Date.now() - lastTake.current < RECHECK_MS - 1000) return;
            const p = useLocationStore.getState().position;
            if (!p) return;
            lastTake.current = Date.now();
            setSnapshot({ lat: p.lat, lng: p.lng, at: new Date().toISOString() });
        };
        take();
        const id = window.setInterval(take, 5_000);
        return () => window.clearInterval(id);
    }, [enabled]);

    const remaining = useMemo(() => stops.filter((s) => !s.place_id || !passedIds.has(s.place_id)), [stops, passedIds]);
    const input: ComputeRouteInput | null =
        enabled && snapshot && destination && remaining.length
            ? {
                  origin: { label: CURRENT_LOCATION_LABEL, lat: snapshot.lat, lng: snapshot.lng },
                  destination,
                  stops: remaining.map(cleanStop),
                  mode,
                  departure_at: snapshot.at,
                  lang,
              }
            : null;
    const live = useRouteSchedule(input);

    let notice: LateNotice | null = null;
    if (input && live.data && !live.isPlaceholderData) {
        for (const s of live.data.stops) {
            if (!s.place_id || dismissed.has(s.place_id) || !s.issue || !CLOSING_STATUSES.has(s.check.status)) continue;
            const plan = planned?.find((p) => p.place_id === s.place_id);
            if (!plan || (plan.issue && CLOSING_STATUSES.has(plan.check.status))) continue;
            const lateMinutes = Math.round((Date.parse(s.arrival_at) - Date.parse(plan.arrival_at)) / 60_000);
            if (lateMinutes < LATE_THRESHOLD_MIN) continue;
            notice = { placeId: s.place_id, name: s.label, lateMinutes, live: s };
            break;
        }
    }

    const fix = useScheduleFix(input, !!notice);
    const reorder = fix.data?.type === ScheduleFixTypes.REORDER && fix.data.stops?.length ? fix.data : null;

    return {
        notice,
        /** Remaining stops in the proposed order (place ids), when the Fix suggests a reorder. */
        reorderIds: reorder ? reorder.stops!.map((s) => s.place_id).filter((id): id is string => !!id) : null,
        reorderLabel: reorder?.label ?? null,
        reorderLoading: !!notice && fix.isFetching,
        dismiss: (placeId: string) => setDismissed((d) => new Set(d).add(placeId)),
    };
};
