import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { useGroupsStore } from "@/stores/groups";
import { toast } from "@/hooks/use-toast";
import { requestLocation } from "@/hooks/use-location-tracking";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import {
    acceptInvite,
    acceptInviteLink,
    clearMeetingPoint,
    createGroup,
    createInvite,
    createInvites,
    declineInvite,
    deleteGroup,
    disableJoinLink,
    enableJoinLink,
    getGroup,
    getGroups,
    getInvitePreview,
    getPublicInvitePreview,
    getMyInvites,
    leaveGroup,
    markArrival,
    removeMember,
    renameGroup,
    revokeInvite,
    setMeetingPoint,
    setSharing,
} from "../services/groups.services";
import type { BulkInviteRow, CreateInviteInput, GroupDetail, GroupSummary, HeadcountEvent, MeetingPoint, SetMeetingPointInput } from "../interfaces/groups.interfaces";

export const GROUPS_KEY = ["groups"] as const;
export const groupKey = (id: string) => ["groups", id] as const;
export const MY_INVITES_KEY = ["group-invites"] as const;
export const invitePreviewKey = (token: string) => ["group-invites", "link", token] as const;

const errorToast = (title: string) => (error: Error) => toast({ title, description: error.message, variant: "error" });

export const useGroups = () => {
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    return useQuery({ queryKey: GROUPS_KEY, queryFn: getGroups, enabled: isLoggedIn, staleTime: 60_000 });
};

export const useGroup = (id: string | null) => useQuery({ queryKey: groupKey(id ?? ""), queryFn: () => getGroup(id!), enabled: !!id, staleTime: 30_000 });

/** Pending invites to the user's phone; polled now and then so new ones show up without a push. */
export const useMyInvites = () => {
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    return useQuery({ queryKey: MY_INVITES_KEY, queryFn: getMyInvites, enabled: isLoggedIn, staleTime: 60_000, refetchInterval: 5 * 60_000 });
};

export const useInvitePreview = (token: string | null) =>
    useQuery({ queryKey: invitePreviewKey(token ?? ""), queryFn: () => getInvitePreview(token!), enabled: !!token, retry: false, staleTime: 0 });

/** A join link opened signed out (landing, sign-up); no retries, a dead link is final. */
export const usePublicInvitePreview = (token: string | null) =>
    useQuery({ queryKey: ["invite-preview-public", token ?? ""], queryFn: () => getPublicInvitePreview(token!), enabled: !!token, retry: false, staleTime: 0 });

/** Puts a fresh group detail in the cache and keeps the summary list in step. */
const useStoreGroup = () => {
    const qc = useQueryClient();
    return (group: GroupDetail) => {
        qc.setQueryData(groupKey(group.id), group);
        qc.setQueryData<GroupSummary[]>(GROUPS_KEY, (list) => list?.map((g) => (g.id === group.id ? { ...g, name: group.name, role: group.role, sharing_enabled: group.sharing_enabled, member_count: group.member_count, sharing_count: group.sharing_count } : g)));
    };
};

export const useCreateGroup = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (name: string) => createGroup(name),
        onSuccess: (group) => {
            qc.setQueryData(groupKey(group.id), group);
            void qc.invalidateQueries({ queryKey: GROUPS_KEY, exact: true });
        },
        onError: errorToast("Could not create the group"),
    });
};

export const useRenameGroup = () => {
    const store = useStoreGroup();
    return useMutation({
        mutationFn: ({ id, name }: { id: string; name: string }) => renameGroup(id, name),
        onSuccess: store,
        onError: errorToast("Could not rename the group"),
    });
};

/** Forgets a group locally after leaving / deleting it. */
const useForgetGroup = () => {
    const qc = useQueryClient();
    return (id: string) => {
        qc.removeQueries({ queryKey: groupKey(id), exact: true });
        qc.setQueryData<GroupSummary[]>(GROUPS_KEY, (list) => list?.filter((g) => g.id !== id));
        const s = useGroupsStore.getState();
        if (s.activeGroupId === id) s.setActiveGroup(null);
        s.clearGroup(id);
    };
};

export const useDeleteGroup = () => {
    const forget = useForgetGroup();
    return useMutation({
        mutationFn: (id: string) => deleteGroup(id),
        onSuccess: (_r, id) => {
            forget(id);
            toast({ title: "Group deleted", duration: 2000 });
        },
        onError: errorToast("Could not delete the group"),
    });
};

export const useLeaveGroup = () => {
    const forget = useForgetGroup();
    return useMutation({
        mutationFn: (id: string) => leaveGroup(id),
        onSuccess: (_r, id) => {
            forget(id);
            toast({ title: "You left the group", duration: 2000 });
        },
        onError: errorToast("Could not leave the group"),
    });
};

export const useRemoveMember = () => {
    const store = useStoreGroup();
    return useMutation({
        mutationFn: ({ id, userId }: { id: string; userId: string }) => removeMember(id, userId),
        onSuccess: store,
        onError: errorToast("Could not remove the member"),
    });
};

/** Turns sharing my location with a group on / off (optimistic). */
export const useSetSharing = () => {
    const qc = useQueryClient();
    const store = useStoreGroup();
    return useMutation({
        mutationFn: ({ id, sharing }: { id: string; sharing: boolean }) => setSharing(id, sharing),
        onMutate: async ({ id, sharing }) => {
            await qc.cancelQueries({ queryKey: GROUPS_KEY });
            const previous = { list: qc.getQueryData<GroupSummary[]>(GROUPS_KEY), detail: qc.getQueryData<GroupDetail>(groupKey(id)) };
            qc.setQueryData<GroupSummary[]>(GROUPS_KEY, (list) => list?.map((g) => (g.id === id ? { ...g, sharing_enabled: sharing } : g)));
            if (previous.detail) qc.setQueryData<GroupDetail>(groupKey(id), { ...previous.detail, sharing_enabled: sharing });
            return previous;
        },
        onSuccess: (group, { sharing }) => {
            store(group);
            toast({ title: sharing ? `Sharing your location with ${group.name}` : `Stopped sharing with ${group.name}`, duration: 2000 });
        },
        onError: (error: Error, { id }, previous) => {
            if (previous?.list) qc.setQueryData(GROUPS_KEY, previous.list);
            if (previous?.detail) qc.setQueryData(groupKey(id), previous.detail);
            toast({ title: "Could not change location sharing", description: error.message, variant: "error" });
        },
    });
};

/** Puts a group's meeting point into its cached detail (after a save, or from the live stream). */
export const patchMeetingPoint = (qc: QueryClient, groupId: string, meeting_point: MeetingPoint | null) =>
    qc.setQueryData<GroupDetail>(groupKey(groupId), (g) => (g ? { ...g, meeting_point } : g));

export const useSetMeetingPoint = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id: string; input: SetMeetingPointInput }) => setMeetingPoint(id, input),
        onSuccess: (point, { id }) => patchMeetingPoint(qc, id, point),
        onError: errorToast("Could not set the meeting point"),
    });
};

export const useClearMeetingPoint = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => clearMeetingPoint(id),
        onSuccess: (_, id) => patchMeetingPoint(qc, id, null),
        onError: errorToast("Could not clear the meeting point"),
    });
};

export const useCreateInvite = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id: string; input: CreateInviteInput }) => createInvite(id, input),
        onSuccess: (_r, { id }) => void qc.invalidateQueries({ queryKey: groupKey(id) }),
    });
};

/** Agency CSV import; the per-row results are shown by the caller. */
export const useCreateInvites = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, rows }: { id: string; rows: BulkInviteRow[] }) => createInvites(id, rows),
        onSuccess: (r, { id }) => {
            void qc.invalidateQueries({ queryKey: groupKey(id) });
            void qc.invalidateQueries({ queryKey: ["trips"] });
            toast({ title: `${r.created} traveller${r.created === 1 ? "" : "s"} invited`, description: r.failed ? `${r.failed} row${r.failed === 1 ? "" : "s"} skipped` : undefined, duration: 3000 });
        },
        onError: errorToast("Could not import the travellers"),
    });
};

/** Turns a trip group's join link on (or replaces it) / off. */
export const useSetJoinLink = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, on }: { id: string; on: boolean }): Promise<{ join_url: string | null }> => (on ? enableJoinLink(id) : disableJoinLink(id)),
        onSuccess: (r, { id, on }) => {
            qc.setQueryData<GroupDetail>(groupKey(id), (g) => (g ? { ...g, join_url: r.join_url } : g));
            void qc.invalidateQueries({ queryKey: ["trips"] });
            toast({ title: on ? "Join link ready" : "Join link turned off", description: on ? "Anyone with the link can join this group." : "The old link no longer works.", duration: 2500 });
        },
        onError: errorToast("Could not change the join link"),
    });
};

/** Puts a headcount change into the cached group (from a tick, or from the live stream). */
export const patchHeadcount = (qc: QueryClient, groupId: string, event: HeadcountEvent) =>
    qc.setQueryData<GroupDetail>(groupKey(groupId), (g) =>
        g
            ? {
                  ...g,
                  headcount: event.headcount,
                  members: event.user_id ? g.members.map((m) => (m.user_id === event.user_id ? { ...m, arrival: event.arrival ?? null } : m)) : event.headcount.here ? g.members : g.members.map((m) => ({ ...m, arrival: null })),
              }
            : g,
    );

/** A guide ticks / unticks a traveller as at the meeting point (optimistic). */
export const useMarkArrival = () => {
    const qc = useQueryClient();
    const store = useStoreGroup();
    return useMutation({
        mutationFn: ({ id, userId, here }: { id: string; userId: string; here: boolean }) => markArrival(id, userId, here),
        onMutate: async ({ id, userId, here }) => {
            await qc.cancelQueries({ queryKey: groupKey(id) });
            const previous = qc.getQueryData<GroupDetail>(groupKey(id));
            if (previous?.headcount) {
                const was = !!previous.members.find((m) => m.user_id === userId)?.arrival;
                const here_count = previous.headcount.here + (here === was ? 0 : here ? 1 : -1);
                patchHeadcount(qc, id, { headcount: { ...previous.headcount, here: here_count }, user_id: userId, arrival: here ? { source: "MANUAL", arrived_at: new Date().toISOString() } : null });
            }
            return previous;
        },
        onSuccess: (group) => store(group),
        onError: (error: Error, { id }, previous) => {
            if (previous) qc.setQueryData(groupKey(id), previous);
            toast({ title: "Could not update the headcount", description: error.message, variant: "error" });
        },
    });
};

export const useRevokeInvite = () => {
    const store = useStoreGroup();
    return useMutation({
        mutationFn: ({ id, inviteId }: { id: string; inviteId: string }) => revokeInvite(id, inviteId),
        onSuccess: (group) => {
            store(group);
            toast({ title: "Invite cancelled", duration: 1500 });
        },
        onError: errorToast("Could not cancel the invite"),
    });
};

/** Accept an in-app invite (by id) or a join link (by token), with the sharing choice made on joining. */
export const useAcceptInvite = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ inviteId, token, sharing }: { inviteId?: string; token?: string; sharing: boolean }) => (token ? acceptInviteLink(token, sharing) : acceptInvite(inviteId!, sharing)),
        onSuccess: (result, { sharing }) => {
            void qc.invalidateQueries({ queryKey: GROUPS_KEY });
            void qc.invalidateQueries({ queryKey: MY_INVITES_KEY, exact: true });
            // Chose to share on joining: sharing needs GPS, so ask now (the browser shows its prompt).
            if (sharing && useLocationStore.getState().permission !== LocationPermissions.GRANTED) void requestLocation();
            toast({ title: result.already_member ? "You're already in this group" : "You joined the group", duration: 2000 });
        },
        onError: errorToast("Could not join the group"),
    });
};

export const useDeclineInvite = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (inviteId: string) => declineInvite(inviteId),
        onSuccess: () => void qc.invalidateQueries({ queryKey: MY_INVITES_KEY, exact: true }),
        onError: errorToast("Could not decline the invite"),
    });
};

/** Groups the user currently shares their location with. */
export const useSharingGroups = () => {
    const { data } = useGroups();
    return (data ?? []).filter((g) => g.sharing_enabled);
};
