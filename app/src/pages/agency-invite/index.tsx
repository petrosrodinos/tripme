import type { FC } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { Building2, LogIn, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAcceptAgencyInvite, useAgencyInvitePreview } from "@/features/agencies/hooks/use-agencies";
import { useSignout } from "@/features/auth/hooks/use-auth";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useAuthStore } from "@/stores/auth";
import { Routes } from "@/routes/routes";
import { AuthCard } from "@/pages/auth/components/auth-card";

/**
 * A staff invite link, signed in or out. Signed in with the invited email: accept. Signed in as
 * someone else: switch account. Signed out: create the account (email locked) or sign in and come
 * back here to accept.
 */
const AgencyInvitePage: FC = () => {
    const { token = "" } = useParams();
    const location = useLocation();
    const navigate = useNavigate();
    const user = useAuthStore((s) => s.user);
    const invite = useAgencyInvitePreview(token);
    const accept = useAcceptAgencyInvite();
    const signOut = useSignout();
    usePageMetadata({ title: invite.data ? `Join ${invite.data.organization_name}` : "Agency invite" });

    if (invite.isPending) {
        return (
            <div className="flex flex-col gap-4">
                <Skeleton className="mx-auto h-9 w-2/3" />
                <Skeleton className="mx-auto h-4 w-1/2" />
                <Skeleton className="h-40 w-full rounded-xl" />
            </div>
        );
    }

    if (!invite.data) {
        return (
            <AuthCard title="This invite doesn't work" subtitle={invite.error?.message}>
                <Button asChild className="w-full">
                    <Link to={user ? Routes.explore : Routes.root}>Go to TripMe</Link>
                </Button>
            </AuthCard>
        );
    }

    const { email, role, organization_name, invited_by } = invite.data;
    const here = location.pathname;
    const summary = (
        <div className="mb-5 flex items-start gap-3 text-[15px]">
            <Building2 className="mt-0.5 size-5 flex-none text-primary" />
            <span>
                {invited_by ? `${invited_by} invited` : "You're invited:"} <span className="font-medium">{email}</span> to join <span className="font-semibold">{organization_name}</span> as{" "}
                {getOrgRoleLabel(role).toLowerCase()}. You'll see the agency's trips and lead the groups you're given.
            </span>
        </div>
    );

    if (user && user.email.toLowerCase() === email.toLowerCase()) {
        return (
            <AuthCard title={`Join ${organization_name}`} subtitle={`Signed in as ${user.email}`}>
                {summary}
                <div className="flex flex-col gap-2">
                    <Button className="w-full" loading={accept.isPending} onClick={() => accept.mutate({ token, agencyName: organization_name })}>
                        Accept and join
                    </Button>
                    <Button variant="ghost" className="w-full" onClick={() => navigate(Routes.explore)} disabled={accept.isPending}>
                        Not now
                    </Button>
                </div>
            </AuthCard>
        );
    }

    if (user) {
        return (
            <AuthCard title={`Join ${organization_name}`} subtitle={`You're signed in as ${user.email}`}>
                {summary}
                <p className="mb-4 text-[14px] text-muted-text">
                    This invite is for {email}. Sign in with that account to accept it, or ask {organization_name} to invite {user.email} instead.
                </p>
                <Button
                    className="w-full"
                    loading={signOut.isPending}
                    onClick={() => signOut.mutate(undefined, { onSuccess: () => navigate(Routes.auth.sign_in, { replace: true, state: { from: here } }) })}
                >
                    <LogIn /> Sign out and switch account
                </Button>
            </AuthCard>
        );
    }

    return (
        <AuthCard title={`Join ${organization_name}`} subtitle="Create your TripMe account, or sign in if you already have one.">
            {summary}
            <div className="flex flex-col gap-2">
                <Button asChild className="w-full">
                    <Link to={`${Routes.auth.sign_up}?agency_invite=${encodeURIComponent(token)}`} state={{ from: here }}>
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
};

export default AgencyInvitePage;
