import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useMe } from "@/features/users/hooks/use-users";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useOnline } from "@/hooks/use-online";
import { PanelHeader } from "../components/panel-header";
import { AccountSection } from "../components/account/account-section";
import { DetailsForm } from "../components/account/details-form";
import { PasswordForm } from "../components/account/password-form";

/** Account details: name, email and phone in one form; the password on its own. */
export default function AccountPage() {
    usePageMetadata({ title: "Account" });
    useSheetSnap("page");
    const online = useOnline();
    const me = useMe();
    const offline = !online;

    return (
        <>
            <PanelHeader title="Account" subtitle="Your name, sign-in details and phone." />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 md:px-6">
                {me.isPending ? (
                    <AccountSkeleton />
                ) : !me.data ? (
                    <div className="py-8 text-center">
                        <p className="text-body text-muted-text">{me.error?.message ?? "Couldn't load your account."}</p>
                        <Button variant="secondary" className="mt-4" onClick={() => void me.refetch()}>
                            Try again
                        </Button>
                    </div>
                ) : (
                    <div className="max-w-md">
                        {offline && <p className="mb-2 rounded-lg bg-muted px-3 py-2 text-[13px] text-muted-text">You're offline — reconnect to change your account details.</p>}
                        <AccountSection title="Your details">
                            <DetailsForm me={me.data} disabled={offline} />
                        </AccountSection>
                        <AccountSection title="Password" description="You'll stay signed in here; your other devices will be signed out.">
                            <PasswordForm disabled={offline} />
                        </AccountSection>
                    </div>
                )}
            </div>
        </>
    );
}

const AccountSkeleton = () => (
    <div className="max-w-md space-y-3 pt-2">
        {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2 py-3">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-10 w-full" />
            </div>
        ))}
    </div>
);
