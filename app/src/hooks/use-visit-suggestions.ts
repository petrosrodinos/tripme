import { useEffect, useRef, useState } from "react";
import { useLocationStore, LocationPermissions } from "@/stores/location";
import { useSavedPlaces } from "@/features/lists/hooks/use-lists";
import { usePreferences } from "@/features/users/hooks/use-users";
import { distanceMeters } from "@/lib/geo";
import type { SavedPlace } from "@/features/lists/interfaces/lists.interfaces";

const RADIUS_M = 50;
const DWELL_MS = 2 * 60_000;
const DISMISSED_KEY = "tripme-visit-dismissed";

const dismissed = (): Record<string, number> => {
    try {
        return JSON.parse(sessionStorage.getItem(DISMISSED_KEY) ?? "{}");
    } catch {
        return {};
    }
};

/**
 * "Are you here?" (§3.12): after 2+ minutes within 50 m of a place from the user's lists, with the
 * app in the foreground, suggest marking it visited. Never marks anything automatically.
 */
export const useVisitSuggestion = () => {
    const { visit_suggestions } = usePreferences();
    const permission = useLocationStore((s) => s.permission);
    const position = useLocationStore((s) => s.position);
    const { data: saved } = useSavedPlaces();
    const [suggestion, setSuggestion] = useState<SavedPlace | null>(null);
    const dwell = useRef<{ id: string; since: number } | null>(null);
    const visitedIds = useRef(new Set<string>());

    useEffect(() => {
        if (!visit_suggestions || permission !== LocationPermissions.GRANTED || !position || !saved?.length || document.hidden) {
            dwell.current = null;
            return;
        }
        const near = saved
            .map((p) => ({ p, d: distanceMeters(position, p) }))
            .filter((x) => x.d <= RADIUS_M && !dismissed()[x.p.place_id] && !visitedIds.current.has(x.p.place_id))
            .sort((a, b) => a.d - b.d)[0];
        if (!near) {
            dwell.current = null;
            return;
        }
        if (dwell.current?.id !== near.p.place_id) dwell.current = { id: near.p.place_id, since: Date.now() };
        else if (Date.now() - dwell.current.since >= DWELL_MS && suggestion?.place_id !== near.p.place_id) setSuggestion(near.p);
    }, [position, saved, permission, visit_suggestions, suggestion]);

    const dismiss = (accepted = false) => {
        if (suggestion) {
            sessionStorage.setItem(DISMISSED_KEY, JSON.stringify({ ...dismissed(), [suggestion.place_id]: Date.now() }));
            if (accepted) visitedIds.current.add(suggestion.place_id);
        }
        setSuggestion(null);
    };

    return { suggestion, dismiss };
};
