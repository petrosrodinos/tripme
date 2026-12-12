import type { GroupInviteStatus, GroupRole } from 'generated/prisma';

export interface MemberLocation {
    lat: number;
    lng: number;
    accuracy: number | null;
    heading: number | null;
    updated_at: Date;
}

export interface GroupMemberView {
    user_id: string;
    name: string;
    role: GroupRole;
    sharing_enabled: boolean;
    joined_at: Date;
    /** Only present while the member shares their location with this group. */
    location: MemberLocation | null;
}

export interface GroupInviteView {
    id: string;
    /** Full number for the person who sent the invite, masked for everyone else. */
    phone: string;
    invitee_name: string | null;
    invited_by: string | null;
    status: GroupInviteStatus;
    expires_at: Date;
    created_at: Date;
}

export interface GroupSummary {
    id: string;
    name: string;
    role: GroupRole;
    sharing_enabled: boolean;
    member_count: number;
    sharing_count: number;
    created_at: Date;
}

export interface MeetingPointView {
    name: string;
    lat: number;
    lng: number;
    address: string | null;
    place_id: string | null;
    google_place_id: string | null;
    set_by: { user_id: string; name: string } | null;
    updated_at: Date;
}

export interface GroupDetail extends GroupSummary {
    members: GroupMemberView[];
    invites: GroupInviteView[];
    meeting_point: MeetingPointView | null;
}

export interface MyInviteView {
    id: string;
    group: { id: string; name: string; member_count: number };
    invited_by: string | null;
    expires_at: Date;
    created_at: Date;
}

export interface InvitePreview {
    group: { id: string; name: string; member_count: number };
    invited_by: string | null;
    expires_at: Date;
    /** The signed-in user is already in this group. */
    already_member: boolean;
}

export type InviteDelivery = 'in_app' | 'link_only';

/** Server-sent events on GET /groups/:id/stream. */
export const GroupStreamEvents = {
    SNAPSHOT: 'snapshot',
    LOCATION: 'location',
    MEMBER_UPDATED: 'member_updated',
    MEMBER_LEFT: 'member_left',
    GROUP_UPDATED: 'group_updated',
    /** An invite was sent, cancelled or declined: the "Waiting to join" list changed. */
    INVITES_UPDATED: 'invites_updated',
    /** The meeting point was set, moved or cleared: `{ meeting_point: MeetingPointView | null }`. */
    MEETING_POINT: 'meeting_point',
    /** The listener is no longer a member (removed, or the group was deleted); the stream closes. */
    REMOVED: 'removed',
} as const;

/** Server-sent events on GET /invites/stream (the signed-in user's own invites). */
export const InviteStreamEvents = {
    /** My pending invites changed (one arrived, was cancelled, or its group was deleted; or I answered one on another device). */
    INVITES_UPDATED: 'invites_updated',
} as const;

/** Payload of `invites_updated`; `received` is set when a new invite just reached the user. */
export interface InvitesUpdatedEvent {
    received?: { group_name: string; invited_by: string | null };
}

/** Why a `removed` event was sent: the user left (on this or another device), was removed, or the group was deleted. */
export type RemovedReason = 'left' | 'removed' | 'deleted';

export interface LocationEventData extends MemberLocation {
    user_id: string;
}
