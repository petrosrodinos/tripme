import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";
import { getAgencyStoreState, useAgencyStore } from "@/stores/agency";
import { deleteGroup } from "@/features/groups/services/groups.services";
import {
    acceptAgencyInvite,
    addStaff,
    createAgency,
    createTrip,
    createTripGroup,
    deleteAgency,
    deleteTrip,
    getAgencies,
    getAgency,
    getAgencyInvitePreview,
    getStaffMember,
    getTrip,
    getTrips,
    removeStaff,
    renameAgency,
    revokeStaffInvite,
    updateStaff,
    updateTrip,
    updateTripGroup,
} from "../services/agencies.services";
import type { AgencyDetail, OrgRole, StaffUpdateInput, TripDetail, TripFilter, TripGroupInput, TripInput } from "../interfaces/agencies.interfaces";

export const AGENCIES_KEY = ["agencies"] as const;
export const agencyKey = (id: string) => ["agencies", id] as const;
export const TRIPS_KEY = ["trips"] as const;
export const tripsKey = (agencyId: string, when: TripFilter) => ["trips", "list", agencyId, when] as const;
export const tripKey = (id: string) => ["trips", id] as const;

const errorToast = (title: string) => (error: Error) => toast({ title, description: error.message, variant: "error" });

export const useAgencies = () => useQuery({ queryKey: AGENCIES_KEY, queryFn: getAgencies, staleTime: 60_000 });

/** Whether I own or work for an agency (so the console is worth showing). False while that is still loading. */
export const useHasAgency = () => (useAgencies().data?.length ?? 0) > 0;

/**
 * The agency the console works in: the one saved in the cookie when I still belong to it, else my first.
 * `agencies` is every agency I own or work for (the switcher).
 */
export const useActiveAgency = () => {
    const agencies = useAgencies();
    const activeId = useAgencyStore((s) => s.activeAgencyId);
    const list = agencies.data ?? [];
    const agency = list.find((a) => a.id === activeId) ?? list[0] ?? null;
    return { agency, agencies: list, query: agencies };
};

/** Work in another agency; its pages are cached per agency id, so nothing needs clearing. */
export const useSwitchAgency = () => useAgencyStore((s) => s.setActiveAgencyId);

/** After leaving or deleting an agency: drop it from the switcher now and fall back to another. */
const forgetAgency = (qc: ReturnType<typeof useQueryClient>, id: string) => {
    qc.removeQueries({ queryKey: agencyKey(id) });
    qc.setQueryData<{ id: string }[]>(AGENCIES_KEY, (list) => list?.filter((a) => a.id !== id));
    if (getAgencyStoreState().activeAgencyId === id) getAgencyStoreState().setActiveAgencyId(null);
    void qc.invalidateQueries({ queryKey: AGENCIES_KEY });
};

export const useAgency = (id: string) => useQuery({ queryKey: agencyKey(id), queryFn: () => getAgency(id), enabled: !!id, staleTime: 30_000 });

export const useTrips = (agencyId: string, when: TripFilter) => useQuery({ queryKey: tripsKey(agencyId, when), queryFn: () => getTrips(agencyId, when), enabled: !!agencyId, staleTime: 30_000 });

/** Trip console: refreshed every 30 s so counts and headcounts stay current. */
export const useTrip = (id: string) => useQuery({ queryKey: tripKey(id), queryFn: () => getTrip(id), enabled: !!id, staleTime: 10_000, refetchInterval: 30_000 });

const useStoreAgency = () => {
    const qc = useQueryClient();
    return (agency: AgencyDetail) => {
        qc.setQueryData(agencyKey(agency.id), agency);
        void qc.invalidateQueries({ queryKey: AGENCIES_KEY, exact: true });
    };
};

const useStoreTrip = () => {
    const qc = useQueryClient();
    return (trip: TripDetail) => {
        qc.setQueryData(tripKey(trip.id), trip);
        void qc.invalidateQueries({ queryKey: [...TRIPS_KEY, "list"] });
        void qc.invalidateQueries({ queryKey: AGENCIES_KEY, exact: true });
    };
};

/** Creates an agency and makes it the console's active one (once it is in the switcher). */
export const useCreateAgency = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (name: string) => createAgency(name),
        onSuccess: async (agency) => {
            qc.setQueryData(agencyKey(agency.id), agency);
            await qc.refetchQueries({ queryKey: AGENCIES_KEY, exact: true });
            getAgencyStoreState().setActiveAgencyId(agency.id);
            toast({ title: `${agency.name} is ready`, description: "Add your guides, then create your first trip.", duration: 3000 });
        },
        onError: errorToast("Could not create the agency"),
    });
};

export const useRenameAgency = () => {
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, name }: { id: string; name: string }) => renameAgency(id, name),
        onSuccess: (agency) => {
            store(agency);
            toast({ title: "Agency renamed", duration: 2000 });
        },
        onError: errorToast("Could not rename the agency"),
    });
};

/** Deletes the agency; the console moves to another agency's overview (or "create your agency"). */
export const useDeleteAgency = () => {
    const qc = useQueryClient();
    const navigate = useNavigate();
    return useMutation({
        mutationFn: (id: string) => deleteAgency(id),
        onSuccess: (_r, id) => {
            forgetAgency(qc, id);
            navigate(Routes.console.root, { replace: true });
            void qc.invalidateQueries({ queryKey: TRIPS_KEY });
            toast({ title: "Agency deleted", duration: 2000 });
        },
        onError: errorToast("Could not delete the agency"),
    });
};

export const useAddStaff = () => {
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, email, role }: { id: string; email: string; role: OrgRole }) => addStaff(id, email, role),
        onSuccess: ({ invite, ...agency }) => {
            store(agency);
            if (invite)
                toast(
                    invite.email_sent
                        ? { title: "Invite sent", description: `${invite.email} joins the team when they create their account.` }
                        : { title: "Couldn't email the invite", description: `Copy the link and send it to ${invite.email} yourself.` },
                );
            else toast({ title: "Added to the team", duration: 2000 });
        },
    });
};

export const useRevokeStaffInvite = () => {
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, inviteId }: { id: string; inviteId: string }) => revokeStaffInvite(id, inviteId),
        onSuccess: (agency) => {
            store(agency);
            toast({ title: "Invite cancelled", duration: 2000 });
        },
        onError: errorToast("Could not cancel the invite"),
    });
};

/** Join an agency from its invite link with the signed-in account; opens it in the console. */
export const useAcceptAgencyInvite = () => {
    const qc = useQueryClient();
    const navigate = useNavigate();
    return useMutation({
        mutationFn: ({ token }: { token: string; agencyName: string }) => acceptAgencyInvite(token),
        onSuccess: async ({ agency_id, already_member }, { agencyName }) => {
            await qc.refetchQueries({ queryKey: AGENCIES_KEY, exact: true });
            toast({ title: already_member ? `You're already on ${agencyName}'s team` : `You joined ${agencyName}`, duration: 2500 });
            getAgencyStoreState().setActiveAgencyId(agency_id);
            navigate(Routes.console.root, { replace: true });
        },
        onError: errorToast("Could not accept the invite"),
    });
};

/** Staff invite preview (invite page, sign-up page); no retries, a dead link is final. */
export const useAgencyInvitePreview = (token: string | null) =>
    useQuery({ queryKey: ["agency-invite", token], queryFn: () => getAgencyInvitePreview(token!), enabled: !!token, retry: false, staleTime: 60_000 });

export const staffMemberKey = (agencyId: string, userId: string) => ["agencies", agencyId, "staff", userId] as const;

/** A team member's profile and the groups they lead. */
export const useStaffMember = (agencyId: string, userId: string) =>
    useQuery({ queryKey: staffMemberKey(agencyId, userId), queryFn: () => getStaffMember(agencyId, userId), enabled: !!agencyId && !!userId });

export const useUpdateStaff = () => {
    const qc = useQueryClient();
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, userId, ...input }: { id: string; userId: string } & StaffUpdateInput) => updateStaff(id, userId, input),
        onSuccess: (agency, { userId, role }) => {
            store(agency);
            void qc.invalidateQueries({ queryKey: staffMemberKey(agency.id, userId) });
            toast({ title: role ? "Role changed" : "Saved", duration: 2000 });
        },
        onError: errorToast("Could not save the changes"),
    });
};

export const useRemoveStaff = () => {
    const qc = useQueryClient();
    const navigate = useNavigate();
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, userId }: { id: string; userId: string }) => removeStaff(id, userId),
        onSuccess: (r, { id }) => {
            if ("left" in r) {
                forgetAgency(qc, id);
                navigate(Routes.console.root, { replace: true });
                toast({ title: "You left the agency", duration: 2000 });
            } else {
                store(r);
                toast({ title: "Removed from the team", duration: 2000 });
            }
        },
        onError: errorToast("Could not remove them"),
    });
};

export const useCreateTrip = () => {
    const store = useStoreTrip();
    return useMutation({
        mutationFn: ({ agencyId, input }: { agencyId: string; input: TripInput }) => createTrip(agencyId, input),
        onSuccess: (trip) => {
            store(trip);
            toast({ title: "Trip created", description: "Add a group for each coach or guide.", duration: 2500 });
        },
    });
};

export const useUpdateTrip = () => {
    const store = useStoreTrip();
    return useMutation({
        mutationFn: ({ id, input }: { id: string; input: Partial<TripInput> }) => updateTrip(id, input),
        onSuccess: (trip) => {
            store(trip);
            toast({ title: "Trip saved", duration: 2000 });
        },
    });
};

export const useDeleteTrip = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteTrip(id),
        onSuccess: (_r, id) => {
            qc.removeQueries({ queryKey: tripKey(id) });
            void qc.invalidateQueries({ queryKey: TRIPS_KEY });
            void qc.invalidateQueries({ queryKey: AGENCIES_KEY });
            toast({ title: "Trip deleted", duration: 2000 });
        },
        onError: errorToast("Could not delete the trip"),
    });
};

export const useSaveTripGroup = () => {
    const store = useStoreTrip();
    return useMutation({
        mutationFn: ({ tripId, groupId, input }: { tripId: string; groupId?: string; input: TripGroupInput }) => (groupId ? updateTripGroup(tripId, groupId, input) : createTripGroup(tripId, input)),
        onSuccess: (trip, { groupId }) => {
            store(trip);
            toast({ title: groupId ? "Group saved" : "Group added", duration: 2000 });
        },
    });
};

export const useDeleteTripGroup = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ groupId }: { tripId: string; groupId: string }) => deleteGroup(groupId),
        onSuccess: (_r, { tripId, groupId }) => {
            qc.removeQueries({ queryKey: ["groups", groupId] });
            void qc.invalidateQueries({ queryKey: tripKey(tripId) });
            toast({ title: "Group deleted", duration: 2000 });
        },
        onError: errorToast("Could not delete the group"),
    });
};
