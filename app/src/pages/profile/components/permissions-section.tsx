import { useState, type FC } from "react";
import { Bell, MapPin, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestNotifications } from "@/features/notifications/hooks/use-push";
import { requestLocation } from "@/hooks/use-location-tracking";
import { usePermissionStatus, type PermissionAccess } from "@/hooks/use-permission-status";
import { showPermissionHelp, type PermissionKind } from "@/stores/permission-help";
import { SettingGroup, SettingRow } from "./setting-row";

const HINTS: Record<PermissionAccess, string> = {
    granted: "Allowed",
    prompt: "Not allowed yet",
    denied: "Blocked in your browser or phone settings",
    unsupported: "Not available on this device",
};

const PermissionRow: FC<{ kind: PermissionKind; icon: LucideIcon; label: string; purpose: string }> = ({ kind, icon, label, purpose }) => {
    const status = usePermissionStatus(kind);
    const [busy, setBusy] = useState(false);

    const turnOn = async () => {
        if (status === "denied") return showPermissionHelp(kind);
        setBusy(true);
        if (kind === "location") await requestLocation();
        else await requestNotifications();
        setBusy(false);
    };

    return (
        <SettingRow
            icon={icon}
            label={
                <span className="block py-2">
                    {label}
                    <span className="block text-[13px] text-muted-text">
                        {HINTS[status]} · {purpose}
                    </span>
                </span>
            }
        >
            {status === "prompt" && (
                <Button size="sm" variant="secondary" loading={busy} onClick={() => void turnOn()}>
                    Allow
                </Button>
            )}
            {status === "denied" && (
                <Button size="sm" variant="secondary" onClick={() => void turnOn()}>
                    How to allow
                </Button>
            )}
        </SettingRow>
    );
};

/** Lets the user grant a permission they skipped or blocked earlier (browser permissions can't be re-prompted once blocked, so that case explains how). */
export const PermissionsSection: FC = () => (
    <SettingGroup title="Permissions">
        <PermissionRow kind="location" icon={MapPin} label="Location" purpose="nearby places, routes and group sharing" />
        <PermissionRow kind="notifications" icon={Bell} label="Notifications" purpose="rain alerts" />
    </SettingGroup>
);
