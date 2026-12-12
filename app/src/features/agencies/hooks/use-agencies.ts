import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";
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
    getTrip,
    getTrips,
    removeStaff,
    renameAgency,
    revokeStaffInvite,
    updateStaff,
    updateTrip,
    updateTripGroup,
} from "../services/agencies.services";
import type { AgencyDetail, OrgRole, TripDetail, TripFilter, TripGroupInput, TripInput } from "../interfaces/agencies.interfaces";

export const AGENCIES_KEY = ["agencies"] as const;
export const agencyKey = (id: string) => ["agencies", id] as const;
export const TRIPS_KEY = ["trips"] as const;
export const tripsKey = (agencyId: string, when: TripFilter) => ["trips", "list", agencyId, when] as const;
export const tripKey = (id: string) => ["trips", id] as const;

const errorToast = (title: string) => (error: Error) => toast({ title, description: error.message, variant: "error" });

export const useAgencies = () => useQuery({ queryKey: AGENCIES_KEY, queryFn: getAgencies, staleTime: 60_000 });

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

export const useCreateAgency = () => {
    const store = useStoreAgency();
    return useMutation({
        mutationFn: (name: string) => createAgency(name),
        onSuccess: (agency) => {
            store(agency);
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

export const useDeleteAgency = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => deleteAgency(id),
        onSuccess: (_r, id) => {
            qc.removeQueries({ queryKey: agencyKey(id) });
            void qc.invalidateQueries({ queryKey: AGENCIES_KEY });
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
            if (invite) toast({ title: "Invite sent", description: `${invite.email} joins the team when they create their account.` });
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

/** Join an agency from its invite link with the signed-in account; opens the agency. */
export const useAcceptAgencyInvite = () => {
    const qc = useQueryClient();
    const navigate = useNavigate();
    return useMutation({
        mutationFn: ({ token }: { token: string; agencyName: string }) => acceptAgencyInvite(token),
        onSuccess: ({ agency_id, already_member }, { agencyName }) => {
            void qc.invalidateQueries({ queryKey: AGENCIES_KEY });
            toast({ title: already_member ? `You're already on ${agencyName}'s team` : `You joined ${agencyName}`, duration: 2500 });
            navigate(Routes.agency.detail(agency_id), { replace: true });
        },
        onError: errorToast("Could not accept the invite"),
    });
};

/** Staff invite preview (invite page, sign-up page); no retries, a dead link is final. */
export const useAgencyInvitePreview = (token: string | null) =>
    useQuery({ queryKey: ["agency-invite", token], queryFn: () => getAgencyInvitePreview(token!), enabled: !!token, retry: false, staleTime: 60_000 });

export const useUpdateStaff = () => {
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, userId, role }: { id: string; userId: string; role: OrgRole }) => updateStaff(id, userId, role),
        onSuccess: (agency) => {
            store(agency);
            toast({ title: "Role changed", duration: 2000 });
        },
        onError: errorToast("Could not change the role"),
    });
};

export const useRemoveStaff = () => {
    const qc = useQueryClient();
    const store = useStoreAgency();
    return useMutation({
        mutationFn: ({ id, userId }: { id: string; userId: string }) => removeStaff(id, userId),
        onSuccess: (r, { id }) => {
            if ("left" in r) {
                qc.removeQueries({ queryKey: agencyKey(id) });
                void qc.invalidateQueries({ queryKey: AGENCIES_KEY });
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
        mutationFn: ({ tripId, groupId, input }: { tripId: string; groupId?: string; input: TripGroupInput }) =>
            groupId ? updateTripGroup(tripId, groupId, input) : createTripGroup(tripId, input),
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
