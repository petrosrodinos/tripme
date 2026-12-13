import { useEffect, useState, type FC } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CalendarDays, ChevronRight, Mail, MapPin, Plus, RotateCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useAcceptInvite, useDeclineInvite, useGroups, useMyInvites } from "@/features/groups/hooks/use-groups";
import type { GroupSummary, MyInvite } from "@/features/groups/interfaces/groups.interfaces";
import { useGroupsStore } from "@/stores/groups";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { useMyTrips } from "@/features/my-trips/hooks/use-my-trips";
import { GroupsHeader } from "../components/groups-header";
import { GroupFormDialog } from "../components/group-form-dialog";
import { JoinDialog } from "../components/join-dialog";

const INVITE_PARAM = "invite";

/** Groups tab: invites waiting for me, then my groups. */
export default function GroupsListPage() {
    usePageMetadata({ title: "Groups" });
    useSheetSnap("half");
    const navigate = useNavigate();
    const online = useOnline();
    const groups = useGroups();
    const invites = useMyInvites();
    const trips = useMyTrips();
    const accept = useAcceptInvite();
    const decline = useDeclineInvite();
    const activeGroupId = useGroupsStore((s) => s.activeGroupId);
    const [createOpen, setCreateOpen] = useState(false);
    const [joining, setJoining] = useState<MyInvite | null>(null);
    const [searchParams, setSearchParams] = useSearchParams();

    // Opened from an invite push notification (`/groups?invite=<id>`).
    const inviteParam = searchParams.get(INVITE_PARAM);
    useEffect(() => {
        if (!inviteParam || !invites.data) return;
        const match = invites.data.find((i) => i.id === inviteParam);
        if (match) setJoining(match);
        const next = new URLSearchParams(searchParams);
        next.delete(INVITE_PARAM);
        setSearchParams(next, { replace: true });
    }, [inviteParam, invites.data, searchParams, setSearchParams]);

    const list = groups.data ?? [];

    return (
        <>
            <GroupsHeader
                title="Travel groups"
                back={{ to: Routes.profile.root, label: "Profile" }}
                actions={
                    <Button variant="soft" size="sm" onClick={() => setCreateOpen(true)} disabled={!online}>
                        <Plus /> New group
                    </Button>
                }
            />

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-8">
                {!!invites.data?.length && (
                    <section aria-label="Invites" className="px-4 pb-2 md:px-6">
                        <Overline>
                            <Mail /> Invites
                        </Overline>
                        <ul className="mt-2 flex flex-col gap-2">
                            {invites.data.map((invite) => (
                                <li key={invite.id} className="rounded-lg bg-surface-card p-3.5">
                                    <div className="title-sm truncate">{invite.group.name}</div>
                                    <div className="text-sm text-muted-text">
                                        {invite.trip
                                            ? `${invite.trip.organization_name} · ${invite.trip.name}`
                                            : `${invite.invited_by ? `${invite.invited_by} invited you` : "You're invited"} · ${invite.group.member_count} member${invite.group.member_count === 1 ? "" : "s"}`}
                                    </div>
                                    <div className="mt-3 flex justify-end gap-2">
                                        <Button size="sm" variant="ghost" onClick={() => decline.mutate(invite.id)} disabled={!online || decline.isPending}>
                                            Decline
                                        </Button>
                                        <Button size="sm" onClick={() => setJoining(invite)} disabled={!online}>
                                            Join
                                        </Button>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    </section>
                )}

                {!!trips.data?.length && (
                    <section aria-label="Your trips" className="mb-2 px-4 md:px-6">
                        <Overline>
                            <CalendarDays /> Your trips
                        </Overline>
                        <ul className="mt-2 flex flex-col gap-2">
                            {trips.data
                                .filter((t) => t.status !== "past")
                                .concat(trips.data.filter((t) => t.status === "past").slice(0, 2))
                                .map((t) => (
                                    <li key={t.id}>
                                        <Link to={t.status === "past" ? Routes.trip.recap(t.id) : Routes.trip.detail(t.id)} className="flex items-center gap-3 rounded-lg bg-surface-card p-3 outline-none hover:bg-surface-strong focus-visible:ring-2 focus-visible:ring-primary">
                                            {t.branding.logo_url ? (
                                                <img src={t.branding.logo_url} alt="" className="size-10 flex-none rounded-md bg-canvas object-contain" />
                                            ) : (
                                                <span className="grid size-10 flex-none place-items-center rounded-md bg-primary-soft text-primary" style={t.branding.brand_color ? { color: t.branding.brand_color } : undefined}>
                                                    <CalendarDays className="size-5" />
                                                </span>
                                            )}
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate font-semibold">{t.name}</span>
                                                <span className="block truncate text-[13px] text-muted-text">
                                                    {t.branding.app_name ?? t.branding.name} · {t.status === "ongoing" ? "on now" : t.status === "upcoming" ? `starts ${formatDate(new Date(`${t.starts_on}T12:00:00`), { day: "numeric", month: "short" })}` : "recap"}
                                                </span>
                                            </span>
                                            <ChevronRight className="size-5 flex-none text-muted-text" />
                                        </Link>
                                    </li>
                                ))}
                        </ul>
                    </section>
                )}

                {groups.isPending && <GroupsSkeleton />}

                {groups.isError && !groups.data && (
                    <EmptyState
                        icon={Users}
                        title="Couldn't load your groups"
                        description={groups.error.message}
                        action={
                            <Button variant="secondary" onClick={() => void groups.refetch()}>
                                <RotateCw /> Retry
                            </Button>
                        }
                    />
                )}

                {groups.data && !list.length && (
                    <EmptyState
                        icon={Users}
                        title="Travel together"
                        description="Make a group for the people you travel with, invite them by phone, and see each other on the map."
                        action={
                            <Button onClick={() => setCreateOpen(true)} disabled={!online}>
                                <Plus /> Create a group
                            </Button>
                        }
                    />
                )}

                {list.length > 0 && (
                    <section aria-label="Your groups" className="mt-2">
                        <Overline className="px-4 md:px-6">
                            <Users /> Your groups
                        </Overline>
                        <ul className="mt-1">
                            {list.map((g) => (
                                <GroupRow key={g.id} group={g} onMap={g.id === activeGroupId} onOpen={() => navigate(Routes.groups.detail(g.id))} />
                            ))}
                        </ul>
                    </section>
                )}
            </div>

            <GroupFormDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={(g) => navigate(Routes.groups.detail(g.id))} />
            <JoinDialog
                open={!!joining}
                onOpenChange={(o) => !o && setJoining(null)}
                groupName={joining?.group.name ?? ""}
                invitedBy={joining?.invited_by ?? null}
                memberCount={joining?.group.member_count ?? 0}
                pending={accept.isPending}
                onJoin={(sharing) =>
                    joining &&
                    accept.mutate(
                        { inviteId: joining.id, sharing },
                        {
                            onSuccess: (r) => {
                                setJoining(null);
                                navigate(Routes.groups.detail(r.group_id));
                            },
                        },
                    )
                }
            />
        </>
    );
}

const GroupRow: FC<{ group: GroupSummary; onMap: boolean; onOpen: () => void }> = ({ group, onMap, onOpen }) => (
    <li>
        <button type="button" onClick={onOpen} className="flex min-h-[64px] w-full items-center gap-3.5 border-b border-hairline-soft px-4 py-2.5 text-left hover:bg-surface-soft/60 md:px-6">
            <div className="grid size-10 flex-none place-items-center rounded-full bg-primary-soft text-primary-pressed">
                <Users className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{group.name}</div>
                <div className="truncate text-sm text-muted-text">
                    {group.trip ? `${group.trip.organization.name} · ${group.trip.name}` : `${group.member_count} member${group.member_count === 1 ? "" : "s"} · ${group.sharing_count} sharing`}
                    {onMap && " · on the map"}
                </div>
            </div>
            <span
                className={cn(
                    "flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-medium",
                    group.sharing_enabled ? "bg-success/10 text-success" : "bg-surface-card text-muted-text",
                )}
            >
                <MapPin className="size-3" /> {group.sharing_enabled ? "Sharing" : "Not sharing"}
            </span>
            <ChevronRight className="size-[18px] flex-none text-muted-text" />
        </button>
    </li>
);

const GroupsSkeleton = () => (
    <div className="flex flex-col gap-3 px-4 pt-3 md:px-6">
        {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3.5">
                <Skeleton className="size-10 rounded-full" />
                <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                </div>
            </div>
        ))}
    </div>
);
