import type { FC } from "react";
import { MapPinOff } from "lucide-react";
import { requestLocation } from "@/hooks/use-location-tracking";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { showPermissionHelp } from "@/stores/permission-help";

/** "Location off — exploring around X" (§3.2). */
export const LocationBanner: FC = () => {
    const permission = useLocationStore((s) => s.permission);
    const position = useLocationStore((s) => s.position);
    const virtual = useLocationStore((s) => s.virtual);
    if (permission === LocationPermissions.GRANTED && position) return null;
    if (permission === LocationPermissions.GRANTED && !position) return null;
    const denied = permission === LocationPermissions.DENIED;
    return (
        <div role="status" className="pointer-events-auto flex items-center gap-2.5 rounded-md bg-surface-raised py-1.5 pl-3 pr-1.5 text-sm text-ink shadow-raised md:max-w-[420px]">
            <MapPinOff className="size-[18px] flex-none text-muted-text" />
            <span className="flex-1">
                {virtual ? (
                    <>
                        Location off — exploring around <b className="font-semibold">{virtual.label ?? "the pin"}</b>
                    </>
                ) : (
                    "Location off — search or tap the map to explore"
                )}
            </span>
            {!denied ? (
                <button type="button" onClick={() => void requestLocation()} className="h-8 rounded-md px-2 font-medium text-primary hover:bg-primary-soft">
                    Turn on
                </button>
            ) : (
                <button type="button" onClick={() => showPermissionHelp("location")} className="h-8 rounded-md px-2 font-medium text-primary hover:bg-primary-soft">
                    How to allow
                </button>
            )}
        </div>
    );
};
