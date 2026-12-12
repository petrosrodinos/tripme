import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Link2Off, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useAcceptInvite, useInvitePreview } from "@/features/groups/hooks/use-groups";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { GroupsHeader } from "@/pages/groups/components/groups-header";
import { JoinSharingChoice } from "@/pages/groups/components/join-dialog";
import { useAuthStore } from "@/stores/auth";
import { JoinLanding } from "./components/join-landing";

/** `/join/:token`: a group invite link. Signed out it shows the invite and offers sign-up / sign-in, which come back here. */
export default function JoinPage() {
    const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
    return isLoggedIn ? <JoinSignedIn /> : <JoinLanding />;
}

function JoinSignedIn() {
    const { token = "" } = useParams();
    usePageMetadata({ title: "Join group" });
    useSheetSnap("page");
    const navigate = useNavigate();
    const preview = useInvitePreview(token);
    const accept = useAcceptInvite();
    const [sharing, setSharing] = useState(false);

    if (preview.isPending) {
        return (
            <div className="flex flex-col gap-3 px-4 pt-6 md:px-6">
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="mt-4 h-20 w-full rounded-lg" />
                <Skeleton className="h-11 w-full rounded-full" />
            </div>
        );
    }

    if (!preview.data) {
        return (
            <>
                <GroupsHeader title="Group invite" back={{ to: Routes.groups.root, label: "Groups" }} />
                <EmptyState
                    icon={Link2Off}
                    title="This invite can't be used"
                    description={preview.error?.message ?? "It may have expired, been cancelled or already used. Ask for a new link."}
                    action={<Button onClick={() => navigate(Routes.groups.root)}>Go to Groups</Button>}
                />
            </>
        );
    }

    const { group, invited_by, already_member, trip } = preview.data;

    return (
        <>
            <GroupsHeader title={group.name} subtitle={trip ? `${trip.organization_name} · ${trip.name}` : invited_by ? `${invited_by} invited you to travel together` : "You're invited to travel together"} />
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 md:px-6">
                <div className="flex items-center gap-2 text-muted-text">
                    <Users className="size-4" /> {trip ? "Your trip group" : `${group.member_count} member${group.member_count === 1 ? "" : "s"}`}
                </div>
                {already_member ? (
                    <>
                        <p className="mt-4 text-body">You're already in this group.</p>
                        <Button className="mt-4 w-full" onClick={() => navigate(Routes.groups.detail(group.id), { replace: true })}>
                            Open group
                        </Button>
                    </>
                ) : (
                    <>
                        <p className="mt-4 text-body text-muted-text">
                            {trip
                                ? "See the meeting point and your guides on the map. If you share your location, only your guides see it, not other travellers."
                                : "Members of a group can see each other on the map — but only those who choose to share their location."}
                        </p>
                        <div className="mt-4">
                            <JoinSharingChoice id="join-link-share" checked={sharing} onCheckedChange={setSharing} />
                        </div>
                        <Button
                            className="mt-4 w-full"
                            loading={accept.isPending}
                            onClick={() => accept.mutate({ token, sharing }, { onSuccess: (r) => navigate(Routes.groups.detail(r.group_id), { replace: true }) })}
                        >
                            Join group
                        </Button>
                        <Button variant="ghost" className="mt-2 w-full" onClick={() => navigate(Routes.groups.root)}>
                            Not now
                        </Button>
                    </>
                )}
            </div>
        </>
    );
}
