import { formatAgo } from "@/lib/format";
import type { GroupMember } from "../interfaces/groups.interfaces";

/** A position older than this is shown faded ("last seen …"). */
export const STALE_AFTER_MS = 10 * 60_000;

const AVATAR_COLORS = ["#cc785c", "#2f7d4a", "#3b6fb6", "#8a5cc2", "#c2410c", "#0f766e", "#b5446e", "#6b7280"];

/** Stable avatar colour per user. */
export const memberColor = (userId: string) => {
    let h = 0;
    for (let i = 0; i < userId.length; i++) h = (h * 31 + userId.charCodeAt(i)) | 0;
    return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
};

/** "Maria Papadopoulou" → "MP", "maria" → "M". */
export const memberInitials = (name: string) =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join("") || "?";

export const isStale = (member: Pick<GroupMember, "location">, now = Date.now()) => !!member.location && now - new Date(member.location.updated_at).getTime() > STALE_AFTER_MS;

/** "Sharing · just now", "Sharing · last seen 12 min ago", "Not sharing". */
export const memberStatus = (member: Pick<GroupMember, "sharing_enabled" | "location">) => {
    if (!member.sharing_enabled) return "Not sharing";
    if (!member.location) return "Sharing · waiting for location";
    return `Sharing · ${isStale(member) ? "last seen " : ""}${formatAgo(member.location.updated_at)}`;
};

/**
 * The members to show: the group's detail, with live data (from the group stream) winning for the
 * members it knows; order stays the server's (by join date), people who joined since come last.
 */
export const mergeLiveMembers = (base: GroupMember[], live: Record<string, GroupMember> | undefined): GroupMember[] => {
    if (!live) return base;
    const merged = base.map((m) => live[m.user_id] ?? m).filter((m) => !!live[m.user_id] || !Object.keys(live).length);
    const extra = Object.values(live).filter((m) => !base.some((b) => b.user_id === m.user_id));
    return [...merged, ...extra];
};
