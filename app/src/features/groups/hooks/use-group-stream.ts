import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { streamSse } from "@/lib/sse";
import { ApiRoutes } from "@/config/api/routes";
import { ApiError } from "@/config/api/axios";
import { getGroupsStoreState } from "@/stores/groups";
import { toast } from "@/hooks/use-toast";
import { useOnline } from "@/hooks/use-online";
import { GROUPS_KEY, groupKey, patchHeadcount, patchMeetingPoint } from "./use-groups";
import { GroupStreamEvents, type GroupDetail, type GroupMember, type GroupSnapshot, type GroupSummary, type HeadcountEvent, type LocationEvent, type MeetingPoint } from "../interfaces/groups.interfaces";

const MAX_BACKOFF_MS = 30_000;

/**
 * Keeps the live members of a group (positions, sharing changes, joins and leaves) in the groups
 * store over the group's server-sent-events stream. Reconnects with backoff; paused while the app
 * is hidden or offline.
 */
export const useGroupStream = (groupId: string | null) => {
    const qc = useQueryClient();
    const online = useOnline();

    useEffect(() => {
        if (!groupId || !online) return;
        let controller: AbortController | null = null;
        let retry: ReturnType<typeof setTimeout> | null = null;
        let attempt = 0;
        let stopped = false;
        const store = getGroupsStoreState();

        const onEvent = ({ event, data }: { event: string; data: unknown }) => {
            attempt = 0;
            switch (event) {
                case GroupStreamEvents.SNAPSHOT: {
                    const snapshot = data as GroupSnapshot;
                    store.setMembers(groupId, snapshot.members);
                    patchMeetingPoint(qc, groupId, snapshot.meeting_point ?? null);
                    if (snapshot.headcount) patchHeadcount(qc, groupId, { headcount: snapshot.headcount });
                    break;
                }
                case GroupStreamEvents.MEETING_POINT:
                    patchMeetingPoint(qc, groupId, (data as { meeting_point: MeetingPoint | null }).meeting_point);
                    break;
                case GroupStreamEvents.HEADCOUNT: {
                    const event = data as HeadcountEvent;
                    patchHeadcount(qc, groupId, event);
                    // Live members win over the cached detail on screen: keep their arrival in step.
                    const live = getGroupsStoreState().live[groupId] ?? {};
                    if (event.user_id) {
                        const m = live[event.user_id];
                        if (m) store.upsertMember(groupId, { ...m, arrival: event.arrival ?? null });
                    } else {
                        for (const m of Object.values(live)) if (m.arrival) store.upsertMember(groupId, { ...m, arrival: null });
                    }
                    break;
                }
                case GroupStreamEvents.LOCATION:
                    store.applyLocation(groupId, data as LocationEvent);
                    break;
                case GroupStreamEvents.MEMBER_UPDATED:
                    store.upsertMember(groupId, data as GroupMember);
                    void qc.invalidateQueries({ queryKey: groupKey(groupId) });
                    break;
                case GroupStreamEvents.MEMBER_LEFT:
                    store.removeMember(groupId, (data as { user_id: string }).user_id);
                    void qc.invalidateQueries({ queryKey: groupKey(groupId) });
                    break;
                case GroupStreamEvents.INVITES_UPDATED:
                    void qc.invalidateQueries({ queryKey: groupKey(groupId) });
                    break;
                case GroupStreamEvents.GROUP_UPDATED:
                    void qc.invalidateQueries({ queryKey: GROUPS_KEY });
                    break;
                case GroupStreamEvents.REMOVED: {
                    stopped = true;
                    const name = qc.getQueryData<GroupDetail>(groupKey(groupId))?.name ?? qc.getQueryData<GroupSummary[]>(GROUPS_KEY)?.find((g) => g.id === groupId)?.name;
                    store.clearGroup(groupId);
                    if (getGroupsStoreState().activeGroupId === groupId) store.setActiveGroup(null);
                    // Drop the cached group (a refetch's 404 would otherwise leave the old data on screen).
                    qc.setQueryData<GroupSummary[]>(GROUPS_KEY, (list) => list?.filter((g) => g.id !== groupId));
                    void qc.resetQueries({ queryKey: groupKey(groupId), exact: true });
                    void qc.invalidateQueries({ queryKey: GROUPS_KEY });
                    const reason = (data as { reason?: string } | null)?.reason;
                    // Leaving is the user's own doing (here or on another device): no need to tell them.
                    if (reason !== "left") {
                        const group = name ?? "the group";
                        toast({ title: reason === "deleted" ? `${group} was deleted` : `You were removed from ${group}` });
                    }
                    break;
                }
            }
        };

        const connect = () => {
            if (stopped || document.hidden) return;
            const own = new AbortController();
            controller = own;
            streamSse(ApiRoutes.groups.stream(groupId), { signal: own.signal, onEvent })
                .catch((error: unknown) => {
                    // Not a member any more (404) — nothing to reconnect to.
                    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) {
                        stopped = true;
                        if (getGroupsStoreState().activeGroupId === groupId) store.setActiveGroup(null);
                    }
                })
                .finally(() => {
                    if (controller === own) controller = null;
                    if (stopped || own.signal.aborted) return;
                    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt++);
                    retry = setTimeout(connect, delay);
                });
        };

        const disconnect = () => {
            if (retry) clearTimeout(retry);
            retry = null;
            controller?.abort();
            controller = null;
        };

        const onVisibility = () => {
            if (document.hidden) disconnect();
            else if (!controller) {
                attempt = 0;
                connect();
            }
        };

        connect();
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            stopped = true;
            disconnect();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [groupId, online, qc]);
};
