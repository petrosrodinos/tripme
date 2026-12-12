import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { GroupMember, LocationEvent } from "@/features/groups/interfaces/groups.interfaces";

const STORE_KEY = "tripme-groups";

interface GroupsState {
    /** Group whose members are shown on the map (persisted). */
    activeGroupId: string | null;
    /** Live members per group, kept up to date by the group stream (never persisted). */
    live: Record<string, Record<string, GroupMember>>;
    setActiveGroup: (id: string | null) => void;
    setMembers: (groupId: string, members: GroupMember[]) => void;
    upsertMember: (groupId: string, member: GroupMember) => void;
    removeMember: (groupId: string, userId: string) => void;
    applyLocation: (groupId: string, event: LocationEvent) => void;
    clearGroup: (groupId: string) => void;
    reset: () => void;
}

export const useGroupsStore = create<GroupsState>()(
    devtools(
        persist(
            (set) => ({
                activeGroupId: null,
                live: {},
                setActiveGroup: (activeGroupId) => set({ activeGroupId }),
                setMembers: (groupId, members) => set((s) => ({ live: { ...s.live, [groupId]: Object.fromEntries(members.map((m) => [m.user_id, m])) } })),
                upsertMember: (groupId, member) => set((s) => ({ live: { ...s.live, [groupId]: { ...s.live[groupId], [member.user_id]: member } } })),
                removeMember: (groupId, userId) =>
                    set((s) => {
                        const group = { ...s.live[groupId] };
                        delete group[userId];
                        return { live: { ...s.live, [groupId]: group } };
                    }),
                applyLocation: (groupId, { user_id, ...location }) =>
                    set((s) => {
                        const member = s.live[groupId]?.[user_id];
                        if (!member || !member.sharing_enabled) return s;
                        return { live: { ...s.live, [groupId]: { ...s.live[groupId], [user_id]: { ...member, location } } } };
                    }),
                clearGroup: (groupId) =>
                    set((s) => {
                        const live = { ...s.live };
                        delete live[groupId];
                        return { live };
                    }),
                reset: () => set({ activeGroupId: null, live: {} }),
            }),
            { name: STORE_KEY, partialize: (s) => ({ activeGroupId: s.activeGroupId }) },
        ),
        { name: STORE_KEY },
    ),
);

export const getGroupsStoreState = () => useGroupsStore.getState();
