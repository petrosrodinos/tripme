import { useState, type FC } from "react";
import { Bell, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { requestLocation } from "@/hooks/use-location-tracking";
import { requestNotifications } from "@/features/notifications/hooks/use-push";
import { usePermissionHelpStore, type PermissionKind } from "@/stores/permission-help";

const COPY: Record<PermissionKind, { icon: typeof MapPin; title: string; why: string; setting: string }> = {
    location: {
        icon: MapPin,
        title: "Location is turned off",
        why: "TripMe needs your location to show what's near you, share it with your travel groups and guide you on routes.",
        setting: "Location",
    },
    notifications: {
        icon: Bell,
        title: "Notifications are turned off",
        why: "TripMe needs notifications to warn you when rain is about to start near you.",
        setting: "Notifications",
    },
};

/** Explains how to allow a blocked permission again, in place (browsers can't be re-prompted from the page once blocked). */
export const PermissionHelpDialog: FC = () => {
    const kind = usePermissionHelpStore((s) => s.kind);
    const close = usePermissionHelpStore((s) => s.close);
    const [checking, setChecking] = useState(false);
    const copy = kind ? COPY[kind] : null;
    const Icon = copy?.icon ?? MapPin;

    const retry = async () => {
        if (!kind) return;
        setChecking(true);
        const ok = kind === "location" ? await requestLocation({ silent: true }) : await requestNotifications();
        setChecking(false);
        if (ok) close();
    };

    return (
        <Dialog open={kind != null} onOpenChange={(open) => !open && close()} closeOnOutsideClick>
            <DialogContent className="max-w-[420px]">
                <DialogHeader>
                    <div className="mb-1 grid size-11 place-items-center rounded-full bg-primary-soft text-primary-pressed">
                        <Icon className="size-5" aria-hidden />
                    </div>
                    <DialogTitle>{copy?.title}</DialogTitle>
                    <DialogDescription>{copy?.why}</DialogDescription>
                </DialogHeader>
                {copy && (
                    <ol className="list-decimal space-y-1.5 pl-5 text-[15px] text-ink">
                        <li>
                            Open the site settings for TripMe — tap the icon at the left of the address bar (lock or sliders), or your phone's Settings for this browser or app.
                        </li>
                        <li>
                            Set <b className="font-semibold">{copy.setting}</b> to <b className="font-semibold">Allow</b>.
                        </li>
                        <li>Come back here and tap “Try again”.</li>
                    </ol>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={close}>
                        Not now
                    </Button>
                    <Button loading={checking} onClick={() => void retry()}>
                        Try again
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
