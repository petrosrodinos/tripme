import { useEffect, useMemo, useRef } from "react";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import { PROXIMITY_METERS } from "@/features/routes/interfaces/routes.interfaces";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { distanceMeters, projectOnPath } from "@/lib/geo";
import { formatDistance } from "@/lib/format";
import { vibrate } from "@/lib/haptics";
import { toast } from "@/hooks/use-toast";
import { subPath } from "../utils/route.utils";
import type { Unit } from "@/features/users/interfaces/users.interfaces";

export interface MoveTarget extends LatLng {
    id: string;
    name: string;
    /** Position along the route (metres), when known. */
    along_m?: number;
}

interface OnTheMoveOptions {
    enabled: boolean;
    path: LatLng[];
    targets: MoveTarget[];
    mode: TravelMode;
    proximityAlerts: boolean;
    units: Unit;
}

/**
 * On the move (§3.7): with an open route and live location, the user's position on the route, the
 * next upcoming POI / stop and its distance, and a one-time proximity notice (toast + vibration)
 * per POI within 200 m (walk) / 500 m (bike) / 1 km (drive). Foreground only; nothing is sent anywhere.
 */
export const useOnTheMove = ({ enabled, path, targets, mode, proximityAlerts, units }: OnTheMoveOptions) => {
    const position = useLocationStore((s) => s.position);
    const permission = useLocationStore((s) => s.permission);
    const live = enabled && permission === LocationPermissions.GRANTED && !!position && path.length > 1;
    const notified = useRef(new Set<string>());

    const placed = useMemo(
        () => targets.map((t) => ({ ...t, along: t.along_m ?? projectOnPath(path, t).along })).sort((a, b) => a.along - b.along),
        [targets, path],
    );

    // New route → notices can fire again.
    useEffect(() => {
        notified.current = new Set();
    }, [path]);

    const me = live ? projectOnPath(path, position!) : null;
    const next = me ? (placed.find((t) => t.along > me.along + 15) ?? null) : null;
    const aheadM = next && me ? Math.max(0, next.along - me.along) : null;
    const travelled = me ? subPath(path, me.along) : [];
    const passedKey = me ? placed.filter((t) => t.along <= me.along + 15).map((t) => t.id).join(",") : "";
    const passedIds = useMemo(() => new Set(passedKey ? passedKey.split(",") : []), [passedKey]);

    const threshold = PROXIMITY_METERS[mode] ?? 200;
    const lat = position?.lat;
    const lng = position?.lng;
    useEffect(() => {
        if (!live || !proximityAlerts || lat == null || lng == null) return;
        for (const t of placed) {
            if (notified.current.has(t.id)) continue;
            const d = distanceMeters({ lat, lng }, t);
            if (d <= threshold) {
                notified.current.add(t.id);
                vibrate([30, 60, 30]);
                toast({ title: `${t.name} is nearby`, description: `${formatDistance(d, units)} away`, duration: 5000 });
                break;
            }
        }
    }, [live, proximityAlerts, lat, lng, placed, threshold, units]);

    return { live, next, aheadM, travelled, passedIds, offRouteM: me?.off ?? null };
};
