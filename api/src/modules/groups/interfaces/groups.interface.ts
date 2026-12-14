import type { ArrivalSource, GroupInviteStatus, GroupRole } from 'generated/prisma';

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
    /** Agency staff of a trip group only: how to reach the traveller. */
    phone?: string | null;
    email?: string | null;
    /** Agency staff of a trip group only: counted at the current meeting point (null = not yet). */
    arrival?: { source: ArrivalSource; arrived_at: Date } | null;
}

export interface GroupInviteView {
    id: string;
    /** Full number for the person who sent the invite (and agency staff), masked for everyone else. */
    phone: string | null;
    email: string | null;
    /** Name the agency gave the traveller (e.g. from a CSV import). */
    name: string | null;
    invitee_name: string | null;
    invited_by: string | null;
    status: GroupInviteStatus;
    expires_at: Date;
    created_at: Date;
}

/** The agency trip a group belongs to. */
export interface TripRef {
    id: string;
    name: string;
    starts_on: Date;
    ends_on: Date;
    organization: { id: string; name: string };
}

export interface GroupSummary {
    id: string;
    name: string;
    role: GroupRole;
    /** Set for an agency trip group. */
    trip: TripRef | null;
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
    /** When the group should be there; optional. */
    meet_at: Date | null;
    set_by: { user_id: string; name: string } | null;
    updated_at: Date;
}

/** Who is at the meeting point (agency staff of a trip group). Travellers only; guides are not counted. */
export interface HeadcountView {
    meet_at: Date | null;
    here: number;
    total: number;
}

export interface GroupDetail extends GroupSummary {
    /** STAFF: works for the agency running the trip (guides are also in the group, owners may not be). MEMBER: everyone else. */
    access: 'MEMBER' | 'STAFF';
    /** Can invite and remove members and set the meeting point (trip groups: agency staff; own groups: the owner). */
    can_manage: boolean;
    /** Can rename or delete the group (trip groups: agency owners; own groups: the owner). */
    can_edit: boolean;
    /** Travellers of a trip group see only the guides and themselves. */
    members: GroupMemberView[];
    invites: GroupInviteView[];
    meeting_point: MeetingPointView | null;
    /** Multi-use join link of a trip group (agency staff only; null when off). */
    join_url: string | null;
    headcount: HeadcountView | null;
}

export interface MyInviteView {
    id: string;
    group: { id: string; name: string; member_count: number };
    /** The agency trip, when the group is part of one. */
    trip: { name: string; organization_name: string } | null;
    invited_by: string | null;
    expires_at: Date;
    created_at: Date;
}

export interface InvitePreview {
    group: { id: string; name: string; member_count: number };
    /** The agency trip, when the group is part of one. */
    trip: { name: string; organization_name: string } | null;
    invited_by: string | null;
    expires_at: Date;
    /** The signed-in user is already in this group (always false in the public preview). */
    already_member: boolean;
    /** The address an agency emailed this invite to: sign-up fills it in. */
    email: string | null;
    /** The number the invite was sent to: sign-up fills it in. */
    phone: string | null;
    /** An account already exists for the invited email or number: they should sign in, not sign up. `hint` is that account's email, masked. */
    existing_account: { matched_on: 'email' | 'phone'; hint: string } | null;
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
    /** Trip group, agency staff only: someone arrived at / was unticked from the meeting point. `HeadcountEvent`. */
    HEADCOUNT: 'headcount',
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

export interface HeadcountEvent {
    headcount: HeadcountView;
    user_id?: string;
    arrival?: { source: ArrivalSource; arrived_at: Date } | null;
}

export interface BulkInviteRowResult {
    /** Position in the request (0-based). */
    index: number;
    ok: boolean;
    delivered?: InviteDelivery;
    email_sent?: boolean;
    error?: string;
}
