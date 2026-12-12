import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { CreateInviteResult, GroupDetail, GroupSummary, InvitePreview, JoinResult, LocationUpdate, MeetingPoint, MyInvite, SetMeetingPointInput } from "../interfaces/groups.interfaces";

const call = async <T>(request: () => Promise<{ data: T }>, fallback: string): Promise<T> => {
    try {
        return (await request()).data;
    } catch (error) {
        throw toApiError(error, fallback);
    }
};

export const getGroups = () => call<GroupSummary[]>(() => axiosInstance.get(ApiRoutes.groups.prefix), "Couldn't load your groups.");

export const getGroup = (id: string) => call<GroupDetail>(() => axiosInstance.get(ApiRoutes.groups.detail(id)), "Couldn't load the group.");

export const createGroup = (name: string) => call<GroupDetail>(() => axiosInstance.post(ApiRoutes.groups.prefix, { name }), "Couldn't create the group.");

export const renameGroup = (id: string, name: string) => call<GroupDetail>(() => axiosInstance.patch(ApiRoutes.groups.detail(id), { name }), "Couldn't rename the group.");

export const deleteGroup = (id: string) => call<{ deleted: boolean }>(() => axiosInstance.delete(ApiRoutes.groups.detail(id)), "Couldn't delete the group.");

export const leaveGroup = (id: string) => call<{ left: boolean }>(() => axiosInstance.post(ApiRoutes.groups.leave(id)), "Couldn't leave the group.");

export const removeMember = (id: string, userId: string) => call<GroupDetail>(() => axiosInstance.delete(ApiRoutes.groups.member(id, userId)), "Couldn't remove the member.");

export const setSharing = (id: string, sharing_enabled: boolean) =>
    call<GroupDetail>(() => axiosInstance.patch(ApiRoutes.groups.me(id), { sharing_enabled }), "Couldn't change location sharing.");

export const setMeetingPoint = (id: string, input: SetMeetingPointInput) =>
    call<MeetingPoint>(() => axiosInstance.put(ApiRoutes.groups.meeting_point(id), input), "Couldn't set the meeting point.");

export const clearMeetingPoint = (id: string) => call<{ cleared: boolean }>(() => axiosInstance.delete(ApiRoutes.groups.meeting_point(id)), "Couldn't clear the meeting point.");

export const createInvite = (id: string, phone: string) => call<CreateInviteResult>(() => axiosInstance.post(ApiRoutes.groups.invites(id), { phone }), "Couldn't send the invite.");

export const getInviteLink = (id: string, inviteId: string) =>
    call<{ share_url: string }>(() => axiosInstance.get(ApiRoutes.groups.invite_link(id, inviteId)), "Couldn't get the invite link.");

export const revokeInvite = (id: string, inviteId: string) => call<GroupDetail>(() => axiosInstance.delete(ApiRoutes.groups.invite(id, inviteId)), "Couldn't cancel the invite.");

export const getMyInvites = () => call<MyInvite[]>(() => axiosInstance.get(ApiRoutes.invites.prefix), "Couldn't load your invites.");

export const acceptInvite = (inviteId: string, sharing_enabled: boolean) =>
    call<JoinResult>(() => axiosInstance.post(ApiRoutes.invites.accept(inviteId), { sharing_enabled }), "Couldn't join the group.");

export const declineInvite = (inviteId: string) => call<{ declined: boolean }>(() => axiosInstance.post(ApiRoutes.invites.decline(inviteId)), "Couldn't decline the invite.");

export const getInvitePreview = (token: string) => call<InvitePreview>(() => axiosInstance.get(ApiRoutes.invites.link(token)), "Couldn't open this invite.");

export const acceptInviteLink = (token: string, sharing_enabled: boolean) =>
    call<JoinResult>(() => axiosInstance.post(ApiRoutes.invites.link_accept(token), { sharing_enabled }), "Couldn't join the group.");

export const sendLocation = (data: LocationUpdate) => call<{ accepted: boolean; shared_with: number }>(() => axiosInstance.post(ApiRoutes.location, data), "Couldn't share your location.");
