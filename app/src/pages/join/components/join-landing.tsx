import { Link, useLocation, useParams } from "react-router-dom";
import { LogIn, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePublicInvitePreview } from "@/features/groups/hooks/use-groups";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { AuthCard } from "@/pages/auth/components/auth-card";

/** A join link opened signed out: what it's for, then create an account or sign in and come back to join. */
export function JoinLanding() {
    const { token = "" } = useParams();
    const here = useLocation().pathname;
    const preview = usePublicInvitePreview(token);
    usePageMetadata({ title: preview.data ? `Join ${preview.data.group.name}` : "Group invite" });

    if (preview.isPending) {
        return (
            <div className="flex flex-col gap-4">
                <Skeleton className="mx-auto h-9 w-2/3" />
                <Skeleton className="mx-auto h-4 w-1/2" />
                <Skeleton className="h-40 w-full rounded-xl" />
            </div>
        );
    }

    if (!preview.data) {
        return (
            <AuthCard title="This invite can't be used" subtitle={preview.error?.message ?? "It may have expired, been cancelled or already used. Ask for a new link."}>
                <Button asChild className="w-full">
                    <Link to={Routes.root}>Go to TripMe</Link>
                </Button>
            </AuthCard>
        );
    }

    const { group, trip, invited_by, email } = preview.data;
    return (
        <AuthCard
            title={`Join ${group.name}`}
            subtitle={trip ? `${trip.organization_name} · ${trip.name}` : invited_by ? `${invited_by} invited you to travel together` : "You're invited to travel together"}
        >
            <div className="mb-5 flex items-start gap-3 text-[15px]">
                <Users className="mt-0.5 size-5 flex-none text-primary" />
                <span>
                    {trip
                        ? `${trip.organization_name} invited ${email ?? "you"} to this trip group. You'll see the meeting point and your guides on the map.`
                        : `${group.member_count} member${group.member_count === 1 ? "" : "s"} so far. Members see each other on the map, but only those who choose to share their location.`}{" "}
                    Create a TripMe account or sign in, then join.
                </span>
            </div>
            <div className="flex flex-col gap-2">
                <Button asChild className="w-full">
                    <Link to={`${Routes.auth.sign_up}?group_invite=${encodeURIComponent(token)}`} state={{ from: here }}>
                        <UserPlus /> Create account
                    </Link>
                </Button>
                <Button asChild variant="secondary" className="w-full">
                    <Link to={Routes.auth.sign_in} state={{ from: here }}>
                        <LogIn /> I have an account: sign in
                    </Link>
                </Button>
            </div>
        </AuthCard>
    );
}
