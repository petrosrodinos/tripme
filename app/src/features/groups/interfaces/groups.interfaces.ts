export const GroupRoles = { OWNER: "OWNER", MEMBER: "MEMBER" } as const;
export type GroupRole = (typeof GroupRoles)[keyof typeof GroupRoles];

export interface MemberLocation {
    lat: number;
    lng: number;
    accuracy: number | null;
    heading: number | null;
    updated_at: string;
}

export interface GroupMember {
    user_id: string;
    name: string;
    role: GroupRole;
    sharing_enabled: boolean;
    joined_at: string;
    /** Only while the member shares their location with the group. */
    location: MemberLocation | null;
}

export interface GroupInvite {
    id: string;
    phone: string;
    invitee_name: string | null;
    invited_by: string | null;
    status: string;
    expires_at: string;
    created_at: string;
}

export interface GroupSummary {
    id: string;
    name: string;
    role: GroupRole;
    sharing_enabled: boolean;
    member_count: number;
    sharing_count: number;
    created_at: string;
}

/** Where the group meets; any member can set, move or clear it. */
export interface MeetingPoint {
    name: string;
    lat: number;
    lng: number;
    address: string | null;
    /** Set when picked from search: the place sheet can open it. */
    place_id: string | null;
    google_place_id: string | null;
    set_by: { user_id: string; name: string } | null;
    updated_at: string;
}

export interface SetMeetingPointInput {
    name: string;
    lat: number;
    lng: number;
    address?: string;
    place_id?: string;
    google_place_id?: string;
}

export interface GroupDetail extends GroupSummary {
    members: GroupMember[];
    invites: GroupInvite[];
    meeting_point: MeetingPoint | null;
}

export interface MyInvite {
    id: string;
    group: { id: string; name: string; member_count: number };
    invited_by: string | null;
    expires_at: string;
    created_at: string;
}

export interface InvitePreview {
    group: { id: string; name: string; member_count: number };
    invited_by: string | null;
    expires_at: string;
    already_member: boolean;
}

export type InviteDelivery = "in_app" | "link_only";

export interface CreateInviteResult {
    invite: { id: string; phone: string; expires_at: string };
    delivered: InviteDelivery;
    share_url: string;
}

export interface JoinResult {
    group_id: string;
    already_member: boolean;
}

export interface LocationUpdate {
    lat: number;
    lng: number;
    accuracy?: number | null;
    heading?: number | null;
}

/** Events on the group's live stream. */
export const GroupStreamEvents = {
    SNAPSHOT: "snapshot",
    LOCATION: "location",
    MEMBER_UPDATED: "member_updated",
    MEMBER_LEFT: "member_left",
    GROUP_UPDATED: "group_updated",
    INVITES_UPDATED: "invites_updated",
    MEETING_POINT: "meeting_point",
    REMOVED: "removed",
} as const;

export interface GroupSnapshot {
    group: { id: string; name: string };
    members: GroupMember[];
    meeting_point: MeetingPoint | null;
}

export interface LocationEvent extends MemberLocation {
    user_id: string;
}

/** Server-sent events on GET /invites/stream (the signed-in user's own invites). */
export const InviteStreamEvents = {
    INVITES_UPDATED: "invites_updated",
} as const;

/** `received` is set when a new invite just arrived. */
export interface InvitesUpdatedEvent {
    received?: { group_name: string; invited_by: string | null };
}
