import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type {
    AddStaffResult,
    AgencyDetail,
    AgencyInvitePreview,
    AgencySummary,
    OrgRole,
    Paginated,
    StaffDetail,
    StaffUpdateInput,
    TripDetail,
    TripFilter,
    TripGroupInput,
    TripInput,
    TripSummary,
} from "../interfaces/agencies.interfaces";

const call = async <T>(request: () => Promise<{ data: T }>, fallback: string): Promise<T> => {
    try {
        return (await request()).data;
    } catch (error) {
        throw toApiError(error, fallback);
    }
};

export const getAgencies = () => call<AgencySummary[]>(() => axiosInstance.get(ApiRoutes.agencies.prefix), "Couldn't load your agencies.");

export const getAgency = (id: string) => call<AgencyDetail>(() => axiosInstance.get(ApiRoutes.agencies.detail(id)), "Couldn't load the agency.");

export const createAgency = (name: string) => call<AgencyDetail>(() => axiosInstance.post(ApiRoutes.agencies.prefix, { name }), "Couldn't create the agency.");

export const renameAgency = (id: string, name: string) => call<AgencyDetail>(() => axiosInstance.patch(ApiRoutes.agencies.detail(id), { name }), "Couldn't rename the agency.");

export const deleteAgency = (id: string) => call<{ deleted: boolean }>(() => axiosInstance.delete(ApiRoutes.agencies.detail(id)), "Couldn't delete the agency.");

export const addStaff = (id: string, email: string, role: OrgRole) => call<AddStaffResult>(() => axiosInstance.post(ApiRoutes.agencies.staff(id), { email, role }), "Couldn't add them.");

export const revokeStaffInvite = (id: string, inviteId: string) => call<AgencyDetail>(() => axiosInstance.delete(ApiRoutes.agencies.staff_invite(id, inviteId)), "Couldn't cancel the invite.");

export const acceptAgencyInvite = (token: string) =>
    call<{ agency_id: string; already_member: boolean }>(() => axiosInstance.post(ApiRoutes.agencies.invite_accept(token)), "Couldn't accept the invite.");

export const getAgencyInvitePreview = (token: string) => call<AgencyInvitePreview>(() => axiosInstance.get(ApiRoutes.agencies.invite_preview(token)), "Couldn't open this invite.");

export const getStaffMember = (id: string, userId: string) => call<StaffDetail>(() => axiosInstance.get(ApiRoutes.agencies.staff_member(id, userId)), "Couldn't load the team member.");

export const updateStaff = (id: string, userId: string, input: StaffUpdateInput) =>
    call<AgencyDetail>(() => axiosInstance.patch(ApiRoutes.agencies.staff_member(id, userId), input), "Couldn't save the changes.");

export const removeStaff = (id: string, userId: string) => call<AgencyDetail | { left: true }>(() => axiosInstance.delete(ApiRoutes.agencies.staff_member(id, userId)), "Couldn't remove them.");

export const getTrips = (agencyId: string, when: TripFilter, page = 1) =>
    call<Paginated<TripSummary>>(() => axiosInstance.get(ApiRoutes.agencies.trips(agencyId), { params: { when, page, limit: 50 } }), "Couldn't load the trips.");

export const createTrip = (agencyId: string, input: TripInput) => call<TripDetail>(() => axiosInstance.post(ApiRoutes.agencies.trips(agencyId), input), "Couldn't create the trip.");

export const getTrip = (id: string) => call<TripDetail>(() => axiosInstance.get(ApiRoutes.trips.detail(id)), "Couldn't load the trip.");

export const updateTrip = (id: string, input: Partial<TripInput>) => call<TripDetail>(() => axiosInstance.patch(ApiRoutes.trips.detail(id), input), "Couldn't save the trip.");

export const deleteTrip = (id: string) => call<{ deleted: boolean }>(() => axiosInstance.delete(ApiRoutes.trips.detail(id)), "Couldn't delete the trip.");

export const createTripGroup = (tripId: string, input: TripGroupInput) => call<TripDetail>(() => axiosInstance.post(ApiRoutes.trips.groups(tripId), input), "Couldn't add the group.");

export const updateTripGroup = (tripId: string, groupId: string, input: Partial<TripGroupInput>) =>
    call<TripDetail>(() => axiosInstance.patch(ApiRoutes.trips.group(tripId, groupId), input), "Couldn't save the group.");
