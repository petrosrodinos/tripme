import { useEffect, useMemo, useState, type FC } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, Copy, FileUp, Flag, Link2, Link2Off, Mail, Map as MapIcon, MoreHorizontal, Pencil, Phone, RefreshCw, Send, ShieldCheck, Trash2, UserMinus, UserPlus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useCreateInvite, useGroup, useMarkArrival, useRemoveMember, useRevokeInvite, useSetJoinLink } from "@/features/groups/hooks/use-groups";
import { useGroupStream } from "@/features/groups/hooks/use-group-stream";
import { getInviteLink } from "@/features/groups/services/groups.services";
import { GroupRoles, type GroupMember } from "@/features/groups/interfaces/groups.interfaces";
import { isStale, memberStatus, mergeLiveMembers } from "@/features/groups/utils/members.utils";
import { useDeleteTripGroup } from "@/features/agencies/hooks/use-agencies";
import type { TripGroup } from "@/features/agencies/interfaces/agencies.interfaces";
import { getArrivalSourceLabel } from "@/config/constants/dropdowns/agencies/arrival-source.options";
import { toast } from "@/hooks/use-toast";
import { formatAgo, formatDistance } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { useGroupsStore } from "@/stores/groups";
import { copyInviteLink } from "@/pages/groups/utils/share";
import { MemberAvatar } from "@/pages/groups/components/member-avatar";
import { CsvImportDialog } from "./csv-import-dialog";
import { TravellerInviteDialog } from "./traveller-invite-dialog";
import { formatMeetTime } from "../utils/meet-time";

type Confirm = { kind: "remove"; member: GroupMember } | { kind: "delete" } | { kind: "rotate" } | { kind: "link-off" };

interface TripGroupPanelProps {
    tripId: string;
    group: TripGroup;
    /** Agency owner: can rename / delete the group and change its guides. */
    canEdit: boolean;
    onEdit: () => void;
}

/**
 * One trip group in the console: live headcount at the meeting point, travellers (contacts,
 * location sharing, tick as here), pending invites, the group's join link, and the way in.
 */
export const TripGroupPanel: FC<TripGroupPanelProps> = ({ tripId, group: summary, canEdit, onEdit }) => {
    const navigate = useNavigate();
    const group = useGroup(summary.id);
    useGroupStream(group.data ? summary.id : null);
    const live = useGroupsStore((s) => s.live[summary.id]);
    const setActiveGroup = useGroupsStore((s) => s.setActiveGroup);

    const mark = useMarkArrival();
    const removeMember = useRemoveMember();
    const revoke = useRevokeInvite();
    const resend = useCreateInvite();
    const joinLink = useSetJoinLink();
    const deleteGroup = useDeleteTripGroup();
    const [inviteOpen, setInviteOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [confirm, setConfirm] = useState<Confirm | null>(null);

    // "x min ago" stays current.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(t);
    }, []);

    const members = useMemo(() => mergeLiveMembers(group.data?.members ?? [], live), [group.data, live]);

    if (group.isPending) {
        return (
            <div className="flex flex-col gap-3">
                <Skeleton className="h-8 w-1/3" />
                <Skeleton className="h-24 w-full rounded-lg" />
                {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full" />
                ))}
            </div>
        );
    }
    if (!group.data) return <EmptyState icon={Users} title="Couldn't open this group" description={group.error?.message} action={<Button onClick={() => void group.refetch()}>Retry</Button>} />;

    const g = group.data;
    const travellers = members.filter((m) => m.role === GroupRoles.MEMBER);
    const guides = members.filter((m) => m.role === GroupRoles.GUIDE);
    const meeting = g.meeting_point;
    const headcount = g.headcount ?? { here: 0, total: travellers.length, meet_at: null };
    const missing = travellers.filter((m) => !m.arrival).length;

    const openLiveMap = () => {
        setActiveGroup(g.id);
        navigate(Routes.groups.detail(g.id));
    };

    /** Sends the invite again (same person: a fresh expiry, and the email goes out once more). */
    const resendInvite = (i: { phone: string | null; email: string | null; name: string | null }) =>
        resend.mutate(
            { id: g.id, input: { phone: i.phone ?? undefined, email: i.email ?? undefined, name: i.name ?? undefined } },
            {
                onSuccess: (r) =>
                    toast(
                        r.email_sent
                            ? { title: "Invite sent again", description: `We emailed ${r.invite.email} the join link.`, duration: 2500 }
                            : { title: "Invite refreshed", description: r.invite.email ? "Couldn't send the email. Copy the link and share it yourself." : "No email on this invite. Copy the link and share it yourself." },
                    ),
                onError: (error) => toast({ title: "Couldn't resend the invite", description: error.message, variant: "error" }),
            },
        );

    const shareInvite = async (inviteId: string) => {
        try {
            const { share_url } = await getInviteLink(g.id, inviteId);
            await copyInviteLink(share_url);
        } catch (error) {
            toast({ title: "Couldn't get the link", description: (error as Error).message, variant: "error" });
        }
    };

    return (
        <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="title-md truncate">{g.name}</h2>
                    <div className="text-[14px] text-muted-text">
                        {guides.length ? `Guide${guides.length === 1 ? "" : "s"}: ${guides.map((m) => m.name).join(", ")}` : "No guide yet"} · {travellers.length} traveller
                        {travellers.length === 1 ? "" : "s"}
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={openLiveMap}>
                        <MapIcon /> Live map
                    </Button>
                    <Button variant="secondary" onClick={() => setImportOpen(true)}>
                        <FileUp /> Import CSV
                    </Button>
                    <Button onClick={() => setInviteOpen(true)}>
                        <UserPlus /> Invite
                    </Button>
                    {canEdit && (
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label="Group actions">
                                    <MoreHorizontal />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                <DropdownMenuItem onSelect={onEdit}>
                                    <Pencil /> Edit group
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirm({ kind: "delete" })}>
                                    <Trash2 /> Delete group
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    )}
                </div>
            </div>

            <section aria-label="Guides" className="mb-3 rounded-lg border border-hairline p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted-text">
                        <ShieldCheck className="size-3.5" /> Guides
                    </div>
                    {canEdit && (
                        <Button size="sm" variant={guides.length ? "secondary" : "default"} onClick={onEdit}>
                            <UserPlus /> {guides.length ? "Add or change guides" : "Add a guide"}
                        </Button>
                    )}
                </div>
                {guides.length ? (
                    <ul className="mt-3 flex flex-wrap gap-2">
                        {guides.map((m) => (
                            <li key={m.user_id}>
                                <Link to={Routes.console.teamMember(m.user_id)} className="flex items-center gap-2 rounded-full border border-hairline py-1 pl-1 pr-3 hover:bg-surface-soft">
                                    <MemberAvatar userId={m.user_id} name={m.name} />
                                    <span className="text-[14px] font-medium">{m.name}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="mt-2 text-[14px] text-muted-text">
                        {canEdit
                            ? "No guide yet. Travellers in this group see their guide's name and phone on their trip page once you add one."
                            : "No guide yet. The agency owner assigns guides to this group."}
                    </p>
                )}
            </section>

            <div className="grid gap-3 md:grid-cols-2">
                <section aria-label="Headcount" className="rounded-lg bg-surface-card p-4">
                    <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted-text">
                        <Flag className="size-3.5" /> Meeting point
                    </div>
                    {meeting ? (
                        <>
                            <div className="title-sm mt-1 truncate">
                                {meeting.name}
                                {meeting.meet_at && <span className="font-normal text-muted-text"> · {formatMeetTime(meeting.meet_at)}</span>}
                            </div>
                            <div className="mt-3 flex items-baseline gap-2">
                                <span className="display-md tabular-nums">
                                    {headcount.here}/{headcount.total}
                                </span>
                                <span className="text-[14px] text-muted-text">{!headcount.total ? "no travellers yet" : missing ? `here · ${missing} not yet` : "everyone's here"}</span>
                            </div>
                            <Progress value={headcount.total ? (headcount.here / headcount.total) * 100 : 0} className="mt-2 h-2" aria-label="Travellers at the meeting point" />
                        </>
                    ) : (
                        <p className="mt-1 text-[14px] text-muted-text">No meeting point. Set one from the live map; travellers who share their location are counted as they arrive.</p>
                    )}
                </section>

                <section aria-label="Join link" className="rounded-lg border border-hairline p-4">
                    <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted-text">
                        <Link2 className="size-3.5" /> Group join link
                    </div>
                    {g.join_url ? (
                        <>
                            <p className="mt-1 text-[14px] text-muted-text">Anyone with this link can join. Post it in your booking confirmation or print it as a QR code.</p>
                            <div className="mt-2 truncate rounded-md bg-surface-soft px-3 py-2 font-mono text-[13px] text-muted-text">{g.join_url}</div>
                            <div className="mt-2 flex flex-wrap gap-2">
                                <Button size="sm" variant="secondary" onClick={() => void copyInviteLink(g.join_url!)}>
                                    <Copy /> Copy
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: "rotate" })}>
                                    <RefreshCw /> New link
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: "link-off" })}>
                                    <Link2Off /> Turn off
                                </Button>
                            </div>
                        </>
                    ) : (
                        <>
                            <p className="mt-1 text-[14px] text-muted-text">One link for the whole group, instead of inviting people one by one.</p>
                            <Button size="sm" className="mt-3" loading={joinLink.isPending} onClick={() => joinLink.mutate({ id: g.id, on: true })}>
                                <Link2 /> Create join link
                            </Button>
                        </>
                    )}
                </section>
            </div>

            <Overline className="mb-2 mt-6">
                <Users /> Travellers
            </Overline>
            {!travellers.length ? (
                <p className="rounded-lg border border-dashed border-hairline p-4 text-[14px] text-muted-text">Nobody has joined yet. Invite travellers, import a CSV, or share the join link.</p>
            ) : (
                <div className="overflow-x-auto rounded-lg border border-hairline">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-[64px]">Here</TableHead>
                                <TableHead>Traveller</TableHead>
                                <TableHead>Contact</TableHead>
                                <TableHead>Location</TableHead>
                                <TableHead className="text-right">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {travellers.map((m) => {
                                const stale = isStale(m, now);
                                const away = meeting && m.location ? distanceMeters(m.location, meeting) : null;
                                return (
                                    <TableRow key={m.user_id}>
                                        <TableCell>
                                            <Checkbox
                                                checked={!!m.arrival}
                                                disabled={!meeting || mark.isPending}
                                                aria-label={m.arrival ? `${m.name} is here (${getArrivalSourceLabel(m.arrival.source)})` : `Mark ${m.name} as here`}
                                                title={
                                                    m.arrival
                                                        ? `${getArrivalSourceLabel(m.arrival.source)} · ${formatAgo(m.arrival.arrived_at)}`
                                                        : meeting
                                                        ? "Tick when they're here"
                                                        : "Set a meeting point first"
                                                }
                                                onCheckedChange={(v) => mark.mutate({ id: g.id, userId: m.user_id, here: !!v })}
                                            />
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-3">
                                                <MemberAvatar userId={m.user_id} name={m.name} dimmed={!m.sharing_enabled || stale} className="size-8 text-[12px]" />
                                                <span className="font-medium">{m.name}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col text-[13px]">
                                                {m.phone && (
                                                    <a href={`tel:${m.phone}`} className="inline-flex items-center gap-1.5 tabular-nums hover:underline">
                                                        <Phone className="size-3.5 text-muted-text" /> {m.phone}
                                                    </a>
                                                )}
                                                {m.email && (
                                                    <a href={`mailto:${m.email}`} className="inline-flex items-center gap-1.5 text-muted-text hover:underline">
                                                        <Mail className="size-3.5" /> {m.email}
                                                    </a>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell className={cn("text-[13px]", m.sharing_enabled && !stale ? "text-success" : "text-muted-text")}>
                                            {memberStatus(m)}
                                            {away != null && <span className="block text-muted-text">{formatDistance(away)} from the meeting point</span>}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="icon-sm" aria-label={`Remove ${m.name}`} onClick={() => setConfirm({ kind: "remove", member: m })}>
                                                <UserMinus />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </div>
            )}

            {g.invites.length > 0 && (
                <>
                    <Overline className="mb-2 mt-6">
                        <UserPlus /> Invited, not joined yet ({g.invites.length})
                    </Overline>
                    <div className="overflow-x-auto rounded-lg border border-hairline">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Contact</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">
                                        <span className="sr-only">Actions</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {g.invites.map((i) => (
                                    <TableRow key={i.id}>
                                        <TableCell className="font-medium">{i.name ?? i.invitee_name ?? "—"}</TableCell>
                                        <TableCell className="text-[13px] text-muted-text">{[i.phone, i.email].filter(Boolean).join(" · ")}</TableCell>
                                        <TableCell className="text-[13px] text-muted-text">
                                            {i.invitee_name ? "On TripMe" : "Not on TripMe yet"} · sent {formatAgo(i.created_at)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-right">
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label="Resend the invite"
                                                title={i.email ? "Resend the invite email" : "Refresh the invite"}
                                                onClick={() => resendInvite(i)}
                                                disabled={resend.isPending}
                                            >
                                                <Send />
                                            </Button>
                                            <Button variant="ghost" size="icon-sm" aria-label="Copy the invite link" title="Copy the invite link" onClick={() => void shareInvite(i.id)}>
                                                <Copy />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label="Cancel the invite"
                                                title="Cancel the invite"
                                                onClick={() => revoke.mutate({ id: g.id, inviteId: i.id })}
                                                disabled={revoke.isPending}
                                            >
                                                <X />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}

            <TravellerInviteDialog open={inviteOpen} onOpenChange={setInviteOpen} group={g} />
            <CsvImportDialog open={importOpen} onOpenChange={setImportOpen} group={g} />
            <ConfirmationDialog
                isOpen={confirm?.kind === "remove"}
                onClose={() => setConfirm(null)}
                title={confirm?.kind === "remove" ? `Remove ${confirm.member.name}?` : "Remove?"}
                description="They leave the group and stop sharing their location with it. They can come back only with a new invite or the join link."
                confirmText="Remove"
                variant="destructive"
                isLoading={removeMember.isPending}
                onConfirm={() => confirm?.kind === "remove" && removeMember.mutate({ id: g.id, userId: confirm.member.user_id }, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "rotate"}
                onClose={() => setConfirm(null)}
                title="Replace the join link?"
                description="The current link stops working. People already in the group stay."
                confirmText="New link"
                isLoading={joinLink.isPending}
                onConfirm={() => joinLink.mutate({ id: g.id, on: true }, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "link-off"}
                onClose={() => setConfirm(null)}
                title="Turn off the join link?"
                description="Nobody new can join with it. People already in the group stay."
                confirmText="Turn off"
                variant="destructive"
                isLoading={joinLink.isPending}
                onConfirm={() => joinLink.mutate({ id: g.id, on: false }, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "delete"}
                onClose={() => setConfirm(null)}
                title={`Delete ${g.name}?`}
                description="Travellers and guides leave it and stop sharing their location through it. This can't be undone."
                confirmText="Delete group"
                variant="destructive"
                isLoading={deleteGroup.isPending}
                onConfirm={() => deleteGroup.mutate({ tripId, groupId: g.id }, { onSuccess: () => setConfirm(null) })}
            />
        </div>
    );
};

export const TripGroupCheck: FC<{ here: number; total: number }> = ({ here, total }) => (
    <span className={cn("inline-flex items-center gap-1 text-[13px] tabular-nums", total && here === total ? "text-success" : "text-muted-text")}>
        <Check className="size-3.5" /> {here}/{total} here
    </span>
);
