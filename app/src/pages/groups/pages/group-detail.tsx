import { useEffect, useMemo, useState, type FC } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { ApiError } from "@/config/api/axios";
import { BadgeCheck, CalendarDays, ChevronRight, Crown, EyeOff, ShieldCheck, LocateFixed, LogOut, Map as MapIcon, MapPin, MoreHorizontal, Pencil, RotateCw, Share2, Trash2, UserMinus, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useClearMeetingPoint, useDeleteGroup, useGroup, useLeaveGroup, useRemoveMember, useRevokeInvite, useSetSharing } from "@/features/groups/hooks/use-groups";
import { useGroupStream } from "@/features/groups/hooks/use-group-stream";
import { getInviteLink } from "@/features/groups/services/groups.services";
import { GroupAccessTypes, GroupRoles, type GroupDetail, type GroupMember } from "@/features/groups/interfaces/groups.interfaces";
import { isStale, memberStatus, mergeLiveMembers } from "@/features/groups/utils/members.utils";
import { requestLocation } from "@/hooks/use-location-tracking";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { useAuthStore } from "@/stores/auth";
import { useGroupsStore } from "@/stores/groups";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { getMapStoreState } from "@/stores/map";
import { useSheetStore } from "@/stores/sheet";
import { formatAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { GroupsHeader } from "../components/groups-header";
import { BackgroundSharingCard } from "../components/background-sharing-card";
import { GroupFormDialog } from "../components/group-form-dialog";
import { HeadcountCard } from "../components/headcount-card";
import { InviteDialog } from "../components/invite-dialog";
import { MeetingPointCard } from "../components/meeting-point-card";
import { MeetingPointDialog } from "../components/meeting-point-dialog";
import { MemberAvatar } from "../components/member-avatar";
import { shareInviteLink } from "../utils/share";

type Confirm = { kind: "leave" } | { kind: "delete" } | { kind: "remove"; member: GroupMember } | { kind: "clear-meeting" };

/** One group: my sharing switch, show on map, the meeting point, members (live) and pending invites. */
export default function GroupDetailPage() {
    const { id = "" } = useParams();
    useSheetSnap("half");
    const navigate = useNavigate();
    const online = useOnline();
    const me = useAuthStore((s) => s.user?.id);
    const group = useGroup(id);
    usePageMetadata({ title: group.data?.name ?? "Group" });

    const activeGroupId = useGroupsStore((s) => s.activeGroupId);
    const setActiveGroup = useGroupsStore((s) => s.setActiveGroup);
    // The active group is already streamed by the map layer; stream this one while it's open otherwise.
    useGroupStream(group.data && id !== activeGroupId ? id : null);
    const live = useGroupsStore((s) => s.live[id]);

    const setSharing = useSetSharing();
    const leave = useLeaveGroup();
    const remove = useDeleteGroup();
    const removeMember = useRemoveMember();
    const revoke = useRevokeInvite();
    const clearMeeting = useClearMeetingPoint();
    const permission = useLocationStore((s) => s.permission);

    const [inviteOpen, setInviteOpen] = useState(false);
    const [renameOpen, setRenameOpen] = useState(false);
    const [meetingOpen, setMeetingOpen] = useState(false);
    const [confirm, setConfirm] = useState<Confirm | null>(null);

    // "x min ago" stays current.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(t);
    }, []);

    const members = useMemo(() => mergeLiveMembers(group.data?.members ?? [], live), [group.data, live]);

    if (group.isPending) return <DetailSkeleton />;
    // Not (or no longer) a member: back to the list.
    if (!group.data && group.error instanceof ApiError && group.error.status === 404) return <Navigate to={Routes.groups.root} replace />;
    if (!group.data) {
        return (
            <>
                <GroupsHeader title="Group" back={{ to: Routes.groups.root, label: "Groups" }} />
                <EmptyState
                    icon={Users}
                    title="Couldn't open this group"
                    description={group.error?.message ?? "You may have left it, or it was deleted."}
                    action={
                        <Button variant="secondary" onClick={() => void group.refetch()}>
                            <RotateCw /> Retry
                        </Button>
                    }
                />
            </>
        );
    }

    const g: GroupDetail = group.data;
    const isTrip = !!g.trip;
    // Agency staff who aren't in the group (owners) see it but have no sharing or "Leave".
    const inGroup = members.some((m) => m.user_id === me);
    const isStaff = g.access === GroupAccessTypes.STAFF;
    // Travellers of an agency trip stay in their group; the agency takes them out.
    const canLeave = inGroup && !(isTrip && g.role === GroupRoles.MEMBER);
    // Own groups: any member invites, the owner removes; trip groups: the agency's staff.
    const isOwner = g.role === GroupRoles.OWNER;
    const canInvite = isTrip ? g.can_manage : true;
    const onMap = activeGroupId === g.id;
    const located = members.filter((m) => m.user_id !== me && m.sharing_enabled && m.location);

    const showOnMap = () => {
        setActiveGroup(g.id);
        if (located.length) getMapStoreState().fitTo(located.map((m) => ({ lat: m.location!.lat, lng: m.location!.lng })));
        useSheetStore.getState().setSnap("peek");
    };

    // The meeting point is managed by whoever set it; once they've left the group, by anyone.
    const meetingCreator = g.meeting_point?.set_by?.user_id ?? null;
    const canManageMeeting = isTrip ? g.can_manage : !meetingCreator || meetingCreator === me || !members.some((m) => m.user_id === meetingCreator);

    const showMeetingPoint = () => {
        const point = g.meeting_point;
        if (!point) return;
        if (!onMap) setActiveGroup(g.id);
        getMapStoreState().panTo({ lat: point.lat, lng: point.lng }, 16);
        useSheetStore.getState().setSnap("peek");
    };

    const focusMember = (m: GroupMember) => {
        if (!m.location) return;
        if (!onMap) setActiveGroup(g.id);
        getMapStoreState().panTo({ lat: m.location.lat, lng: m.location.lng }, 16);
        useSheetStore.getState().setSnap("peek");
    };

    const toggleSharing = async (sharing: boolean) => {
        // Sharing needs a GPS fix: ask for location first (the browser shows its own prompt).
        // If it's blocked, requestLocation shows the "allow location again" dialog.
        if (sharing && permission !== LocationPermissions.GRANTED && !(await requestLocation())) return;
        setSharing.mutate({ id: g.id, sharing });
    };

    const shareLink = async (inviteId: string) => {
        try {
            const { share_url } = await getInviteLink(g.id, inviteId);
            await shareInviteLink(share_url, g.name);
        } catch (error) {
            toast({ title: "Couldn't get the link", description: (error as Error).message, variant: "error" });
        }
    };

    return (
        <>
            <GroupsHeader
                title={g.name}
                back={{ to: Routes.groups.root, label: "Groups" }}
                actions={
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="Group actions" disabled={!online}>
                                <MoreHorizontal />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            {g.can_edit && (
                                <DropdownMenuItem onSelect={() => setRenameOpen(true)}>
                                    <Pencil /> Rename
                                </DropdownMenuItem>
                            )}
                            {canLeave && (
                                <DropdownMenuItem onSelect={() => setConfirm({ kind: "leave" })}>
                                    <LogOut /> Leave group
                                </DropdownMenuItem>
                            )}
                            {g.can_edit && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirm({ kind: "delete" })}>
                                        <Trash2 /> Delete group
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                }
                subtitle={
                    isTrip
                        ? `${g.trip!.organization.name} · ${g.trip!.name}${isStaff ? ` · ${g.member_count} in group · ${g.sharing_count} sharing` : ""}`
                        : `${g.member_count} member${g.member_count === 1 ? "" : "s"} · ${g.sharing_count} sharing`
                }
            />

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                {isTrip && (
                    <Link to={Routes.trip.detail(g.trip!.id)} className="mb-3 flex items-center gap-3 rounded-lg bg-primary-soft p-3.5 outline-none focus-visible:ring-2 focus-visible:ring-primary">
                        <CalendarDays className="size-5 flex-none text-primary" />
                        <span className="min-w-0 flex-1">
                            <span className="block font-semibold">{g.trip!.name}</span>
                            <span className="block text-[13px] text-muted-text">Itinerary, announcements, ask your guide, SOS</span>
                        </span>
                        <ChevronRight className="size-5 flex-none text-muted-text" />
                    </Link>
                )}
                {inGroup && (
                <div className="flex items-start gap-3 rounded-lg border border-hairline p-3.5">
                    <MapPin className={cn("mt-0.5 size-5 flex-none", g.sharing_enabled ? "text-success" : "text-muted-text")} />
                    <label htmlFor="group-share" className="min-w-0 flex-1 cursor-pointer">
                        <span className="block font-medium">Share my location</span>
                        <span className="block text-[13px] text-muted-text">
                            {isTrip && !isStaff
                                ? g.sharing_enabled
                                    ? "Only your guides see where you are, not other travellers."
                                    : "Your guides can't see where you are."
                                : g.sharing_enabled
                                ? permission === LocationPermissions.GRANTED
                                    ? "Members see where you are while the app is open."
                                    : "Location is off on this device — members see your last position."
                                : "Members of this group can't see where you are."}
                        </span>
                    </label>
                    <Switch id="group-share" checked={g.sharing_enabled} onCheckedChange={(v) => void toggleSharing(v)} disabled={!online || setSharing.isPending} />
                </div>
                )}
                {inGroup && <BackgroundSharingCard sharing={g.sharing_enabled} />}

                <div className="mt-3 flex gap-2">
                    {onMap ? (
                        <Button variant="secondary" className="flex-1" onClick={() => setActiveGroup(null)}>
                            <EyeOff /> Hide from map
                        </Button>
                    ) : (
                        <Button variant="secondary" className="flex-1" onClick={showOnMap}>
                            <MapIcon /> Show on map
                        </Button>
                    )}
                    {canInvite && (
                        <Button className="flex-1" onClick={() => (isTrip ? navigate(Routes.console.trip(g.trip!.id)) : setInviteOpen(true))} disabled={!online}>
                            <UserPlus /> {isTrip ? "Travellers" : "Invite"}
                        </Button>
                    )}
                </div>

                <MeetingPointCard
                    point={g.meeting_point}
                    canManage={canManageMeeting}
                    online={online}
                    onSet={() => setMeetingOpen(true)}
                    onClear={() => setConfirm({ kind: "clear-meeting" })}
                    onShowOnMap={showMeetingPoint}
                />

                {isStaff && g.meeting_point && g.headcount && <HeadcountCard groupId={g.id} point={g.meeting_point} headcount={g.headcount} members={members} online={online} />}

                <Overline className="mt-6">
                    <Users /> {isTrip && !isStaff ? "Your guides" : "Members"}
                </Overline>
                <ul className="mt-1">
                    {members.map((m) => {
                        const self = m.user_id === me;
                        const stale = isStale(m, now);
                        return (
                            <li key={m.user_id} className="flex min-h-[60px] items-center gap-3 border-b border-hairline-soft py-2">
                                <button
                                    type="button"
                                    className="flex min-w-0 flex-1 items-center gap-3 text-left disabled:cursor-default"
                                    onClick={() => focusMember(m)}
                                    disabled={!m.location || self}
                                    title={m.location && !self ? "Show on the map" : undefined}
                                >
                                    <MemberAvatar userId={m.user_id} name={m.name} dimmed={!m.sharing_enabled || stale} />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 truncate font-medium">
                                            {m.name}
                                            {self && <span className="font-normal text-muted-text">(you)</span>}
                                            {m.role === GroupRoles.OWNER && <Crown className="size-3.5 flex-none text-primary" aria-label="Owner" />}
                                            {m.role === GroupRoles.GUIDE && (
                                                <span className="inline-flex flex-none items-center gap-0.5 rounded-full bg-primary-soft px-1.5 text-[11px] font-semibold text-primary-pressed">
                                                    <ShieldCheck className="size-3" /> Guide
                                                </span>
                                            )}
                                            {isStaff && m.arrival && <BadgeCheck className="size-3.5 flex-none text-success" aria-label="At the meeting point" />}
                                        </div>
                                        <div className={cn("truncate text-[13px]", m.sharing_enabled && !stale ? "text-success" : "text-muted-text")}>{memberStatus(m)}</div>
                                    </div>
                                    {m.location && !self && <LocateFixed className="size-4 flex-none text-muted-text" />}
                                </button>
                                {g.can_manage && !self && (!isTrip || m.role === GroupRoles.MEMBER) && (
                                    <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.name}`} onClick={() => setConfirm({ kind: "remove", member: m })} disabled={!online}>
                                        <UserMinus />
                                    </Button>
                                )}
                            </li>
                        );
                    })}
                </ul>

                {g.invites.length > 0 && (
                    <>
                        <Overline className="mt-6">
                            <UserPlus /> Waiting to join
                        </Overline>
                        <ul className="mt-1">
                            {g.invites.map((i) => (
                                <li key={i.id} className="flex min-h-[56px] items-center gap-2 border-b border-hairline-soft py-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-medium">{i.name ?? i.invitee_name ?? i.phone ?? i.email}</div>
                                        <div className="truncate text-[13px] text-muted-text">
                                            {i.invitee_name ? "On TripMe" : "Not on TripMe yet"}
                                            {i.invited_by ? ` · invited by ${i.invited_by}` : ""} · {formatAgo(i.created_at)}
                                        </div>
                                    </div>
                                    <Button variant="ghost" size="icon-sm" aria-label="Share the invite link" onClick={() => void shareLink(i.id)} disabled={!online}>
                                        <Share2 />
                                    </Button>
                                    {g.can_manage && (
                                        <Button variant="ghost" size="icon-sm" aria-label="Cancel invite" onClick={() => revoke.mutate({ id: g.id, inviteId: i.id })} disabled={!online || revoke.isPending}>
                                            <X />
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </>
                )}
            </div>

            <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} group={g} />
            <GroupFormDialog open={renameOpen} onOpenChange={setRenameOpen} group={g} />
            <MeetingPointDialog open={meetingOpen} onOpenChange={setMeetingOpen} groupId={g.id} current={g.meeting_point} withTime={isTrip} />
            <ConfirmationDialog
                isOpen={confirm?.kind === "clear-meeting"}
                onClose={() => setConfirm(null)}
                title="Clear the meeting point?"
                description="It's removed for everyone in the group."
                confirmText="Clear"
                variant="destructive"
                isLoading={clearMeeting.isPending}
                onConfirm={() => clearMeeting.mutate(g.id, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "leave"}
                onClose={() => setConfirm(null)}
                title={`Leave ${g.name}?`}
                description={
                    isTrip
                        ? `You'll stop sharing your location with the group. Ask ${g.trip!.organization.name} if you want to come back.`
                        : isOwner && g.member_count > 1
                        ? "You'll stop seeing the group and sharing your location with it. Ownership passes to the member who joined first."
                        : g.member_count === 1
                          ? "You're the only member, so the group will be deleted."
                          : "You'll stop seeing the group and sharing your location with it. You'll need a new invite to come back."
                }
                confirmText="Leave"
                variant="destructive"
                isLoading={leave.isPending}
                onConfirm={() => leave.mutate(g.id, { onSuccess: () => navigate(Routes.groups.root, { replace: true }) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "delete"}
                onClose={() => setConfirm(null)}
                title={`Delete ${g.name}?`}
                description="The group is removed for everyone, and nobody's location is shared through it any more. This can't be undone."
                confirmText="Delete group"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => remove.mutate(g.id, { onSuccess: () => navigate(Routes.groups.root, { replace: true }) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "remove"}
                onClose={() => setConfirm(null)}
                title={confirm?.kind === "remove" ? `Remove ${confirm.member.name}?` : "Remove member?"}
                description="They'll leave the group and stop seeing its members. They can come back only with a new invite."
                confirmText="Remove"
                variant="destructive"
                isLoading={removeMember.isPending}
                onConfirm={() => confirm?.kind === "remove" && removeMember.mutate({ id: g.id, userId: confirm.member.user_id }, { onSuccess: () => setConfirm(null) })}
            />
        </>
    );
}

const DetailSkeleton: FC = () => (
    <div className="flex flex-col gap-3 px-4 pt-4 md:px-6 md:pt-5">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-3 h-16 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-full" />
        {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="mt-2 h-12 w-full" />
        ))}
    </div>
);
