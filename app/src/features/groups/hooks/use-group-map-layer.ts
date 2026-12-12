import { useEffect, useMemo, useState } from "react";
import { useGroupsStore } from "@/stores/groups";
import { useAuthStore } from "@/stores/auth";
import { getMapStoreState, type MapMarker } from "@/stores/map";
import { formatAgo } from "@/lib/format";
import { useGroupStream } from "./use-group-stream";
import { useGroup, useGroups } from "./use-groups";
import { isStale, memberColor, memberInitials } from "../utils/members.utils";

const LAYER = "group-members";
const MEETING_LAYER = "group-meeting-point";

/**
 * Shows the active group's members who share their location on the map (everywhere in the app),
 * live over the group stream, and the group's meeting point. The signed-in user is the blue dot
 * already and is left out.
 */
export const useGroupMapLayer = () => {
    const activeGroupId = useGroupsStore((s) => s.activeGroupId);
    const groups = useGroups();
    const setActiveGroup = useGroupsStore((s) => s.setActiveGroup);
    // Agency staff can follow a trip group they aren't in: it's in their reach when it loads.
    const inList = !!activeGroupId && !!groups.data?.some((g) => g.id === activeGroupId);
    const staffView = useGroup(activeGroupId && groups.data && !inList ? activeGroupId : null);
    // A group left / deleted on another device stops being the active one.
    const valid = !!activeGroupId && (!groups.data || inList || !!staffView.data);
    const gone = !!activeGroupId && !!groups.data && !inList && !staffView.data && !staffView.isPending;
    useEffect(() => {
        if (gone) setActiveGroup(null);
    }, [gone, setActiveGroup]);

    const groupId = valid ? activeGroupId : null;
    useGroupStream(groupId);

    const members = useGroupsStore((s) => (groupId ? s.live[groupId] : undefined));
    const me = useAuthStore((s) => s.user?.id);
    // Re-evaluates "stale" and "x min ago" once a minute.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 60_000);
        return () => clearInterval(t);
    }, []);

    const markers = useMemo<MapMarker[]>(
        () =>
            Object.values(members ?? {})
                .filter((m) => m.user_id !== me && m.sharing_enabled && m.location)
                .map((m) => ({
                    id: `member:${m.user_id}`,
                    lat: m.location!.lat,
                    lng: m.location!.lng,
                    category: "OTHER",
                    variant: "member",
                    label: `${m.name} · ${formatAgo(m.location!.updated_at)}`,
                    text: memberInitials(m.name),
                    color: memberColor(m.user_id),
                    stale: isStale(m, now),
                })),
        [members, me, now],
    );

    useEffect(() => {
        if (markers.length) getMapStoreState().setLayer(LAYER, { markers });
        else getMapStoreState().clearLayer(LAYER);
    }, [markers]);
    // The meeting point comes with the group's details (kept current by the stream).
    const meeting = useGroup(groupId).data?.meeting_point ?? null;
    useEffect(() => {
        if (!groupId || !meeting) return getMapStoreState().clearLayer(MEETING_LAYER);
        getMapStoreState().setLayer(MEETING_LAYER, {
            markers: [
                {
                    id: `meeting:${groupId}`,
                    // Picked from search: tapping opens the place (with Directions).
                    placeId: meeting.place_id ?? undefined,
                    lat: meeting.lat,
                    lng: meeting.lng,
                    category: "OTHER",
                    variant: "meeting",
                    label: `Meeting point: ${meeting.name}`,
                    text: meeting.name,
                },
            ],
        });
    }, [groupId, meeting]);

    useEffect(
        () => () => {
            getMapStoreState().clearLayer(LAYER);
            getMapStoreState().clearLayer(MEETING_LAYER);
        },
        [],
    );
};
