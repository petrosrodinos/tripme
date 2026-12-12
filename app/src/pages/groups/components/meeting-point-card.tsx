import type { FC } from "react";
import { useNavigate } from "react-router-dom";
import { Flag, Map as MapIcon, MoreHorizontal, Navigation, Pencil, Plus, Route as RouteIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { MeetingPoint } from "@/features/groups/interfaces/groups.interfaces";
import { meetingPointNavigationUrl, planRouteToMeetingPoint } from "@/features/groups/utils/meeting-point.utils";
import { usePreferences } from "@/features/users/hooks/use-users";
import { formatAgo, formatDistance } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { Routes } from "@/routes/routes";
import { formatMeetTime } from "@/pages/agency/utils/meet-time";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { useAuthStore } from "@/stores/auth";

interface MeetingPointCardProps {
    point: MeetingPoint | null;
    /** Own groups: whoever set it (anyone, once they've left); trip groups: the agency's staff. */
    canManage: boolean;
    online: boolean;
    onSet: () => void;
    onClear: () => void;
    onShowOnMap: () => void;
}

/** The group's meeting point with directions (Maps app or TripMe's route planner), or a prompt to set one. */
export const MeetingPointCard: FC<MeetingPointCardProps> = ({ point, canManage, online, onSet, onClear, onShowOnMap }) => {
    const navigate = useNavigate();
    const prefs = usePreferences();
    const me = useAuthStore((s) => s.user?.id);
    const permission = useLocationStore((s) => s.permission);
    const position = useLocationStore((s) => s.position);
    const here = permission === LocationPermissions.GRANTED && position ? { lat: position.lat, lng: position.lng } : null;

    if (!point) {
        return (
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-dashed border-hairline p-3.5">
                <Flag className="size-5 flex-none text-muted-text" />
                <div className="min-w-0 flex-1">
                    <div className="font-medium">No meeting point yet</div>
                    <div className="text-[13px] text-muted-text">Pick where to meet: where you are, or any place.</div>
                </div>
                <Button size="sm" variant="soft" onClick={onSet} disabled={!online}>
                    <Plus /> Set
                </Button>
            </div>
        );
    }

    const away = here ? distanceMeters(here, point) : null;
    const setBy = point.set_by ? (point.set_by.user_id === me ? "you" : point.set_by.name) : null;
    const routeInApp = () => {
        planRouteToMeetingPoint(point, here);
        navigate(Routes.routes.planner);
    };

    return (
        <section aria-label="Meeting point" className="mt-3 rounded-lg bg-surface-card p-3.5">
            <div className="flex items-start gap-3">
                <span className="grid size-10 flex-none place-items-center rounded-full bg-primary text-primary-foreground">
                    <Flag className="size-5" fill="currentColor" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold uppercase tracking-wide text-muted-text">Meeting point</div>
                    <div className="title-sm truncate">
                        {point.name}
                        {point.meet_at && <span className="font-normal text-muted-text"> · {formatMeetTime(point.meet_at)}</span>}
                    </div>
                    {point.address && <div className="truncate text-[13px] text-muted-text">{point.address}</div>}
                    <div className="truncate text-[13px] text-muted-text">
                        {[away != null ? `${formatDistance(away, prefs.units)} away` : null, setBy ? `set by ${setBy} ${formatAgo(point.updated_at)}` : formatAgo(point.updated_at)]
                            .filter(Boolean)
                            .join(" · ")}
                    </div>
                </div>
                {canManage && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon-sm" aria-label="Meeting point actions" disabled={!online}>
                                <MoreHorizontal />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onSelect={onSet}>
                                <Pencil /> Change
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-error focus:text-error" onSelect={onClear}>
                                <Trash2 /> Clear for everyone
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
            </div>
            <div className="mt-3 flex gap-2">
                <Button asChild size="sm" className="flex-1">
                    <a href={meetingPointNavigationUrl(point, prefs.default_travel_mode, here)} target="_blank" rel="noreferrer">
                        <Navigation /> Directions
                    </a>
                </Button>
                <Button size="sm" variant="secondary" className="flex-1" onClick={routeInApp}>
                    <RouteIcon /> Route
                </Button>
                <Button size="icon-sm" variant="secondary" aria-label="Show the meeting point on the map" title="Show on map" onClick={onShowOnMap}>
                    <MapIcon />
                </Button>
            </div>
        </section>
    );
};
