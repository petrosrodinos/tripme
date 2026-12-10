import type { FC } from "react";
import { Globe, Locate, Map as MapIcon, LocateFixed, LocateOff, Minus, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
import { MapFab, MapFabs } from "@/components/layout/map-overlay";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { useMapStore } from "@/stores/map";
import { useExploreStore } from "@/stores/explore";
import { requestLocation } from "@/hooks/use-location-tracking";
import { cn } from "@/lib/utils";

/** Recenter / follow-me (§3.2): turns follow mode back on and drops any "Search this area" point. */
export const RecenterFab: FC = () => {
    const permission = useLocationStore((s) => s.permission);
    const position = useLocationStore((s) => s.position);
    const following = useLocationStore((s) => s.following);
    const off = permission !== LocationPermissions.GRANTED;
    const follow = !off && following;
    return (
        <MapFab
            label={off ? "Turn on location" : follow ? "Following your location" : "Recenter on me"}
            active={follow}
            onClick={() => {
                if (off) {
                    void requestLocation();
                    return;
                }
                useExploreStore.getState().setAreaCenter(null);
                useLocationStore.getState().setFollowing(true);
                if (position) useMapStore.getState().panTo({ lat: position.lat, lng: position.lng }, 16);
            }}
        >
            {off ? <LocateOff className="size-[22px]" /> : follow ? <LocateFixed className="size-[22px]" /> : <Locate className="size-[22px]" />}
        </MapFab>
    );
};

/** Switches between the styled map and the Earth-style satellite view. */
export const MapStyleFab: FC = () => {
    const mapType = useMapStore((s) => s.mapType);
    const setMapType = useMapStore((s) => s.setMapType);
    const satellite = mapType === "satellite";
    return (
        <MapFab label={satellite ? "Switch to map view" : "Switch to satellite view"} active={satellite} onClick={() => setMapType(satellite ? "roadmap" : "satellite")}>
            {satellite ? <MapIcon className="size-5" /> : <Globe className="size-5" />}
        </MapFab>
    );
};

export const ExploreFabs: FC<{ onFilters: () => void; filtersActive: boolean }> = ({ onFilters, filtersActive }) => (
    <MapFabs>
        <div className="md:hidden">
            <MapFab label="Filters" onClick={onFilters} badge={filtersActive}>
                <SlidersHorizontal className="size-5" />
            </MapFab>
        </div>
        <MapStyleFab />
        <RecenterFab />
    </MapFabs>
);

/** Desktop zoom buttons (top right). */
export const ZoomControls: FC = () => {
    const zoomBy = useMapStore((s) => s.zoomBy);
    return (
        <div className="pointer-events-auto absolute right-4 top-4 z-20 hidden flex-col overflow-hidden rounded-md bg-surface-raised shadow-raised md:flex">
            <button type="button" aria-label="Zoom in" onClick={() => zoomBy(1)} className="grid size-10 place-items-center text-ink hover:bg-surface-soft">
                <Plus className="size-5" />
            </button>
            <span className="mx-2 h-px bg-hairline" />
            <button type="button" aria-label="Zoom out" onClick={() => zoomBy(-1)} className="grid size-10 place-items-center text-ink hover:bg-surface-soft">
                <Minus className="size-5" />
            </button>
        </div>
    );
};

export const SearchAreaPill: FC<{ visible: boolean; onClick: () => void; className?: string }> = ({ visible, onClick, className }) =>
    visible ? (
        <button
            type="button"
            onClick={onClick}
            className={cn(
                "pointer-events-auto inline-flex h-10 items-center gap-2 self-center rounded-full bg-ink px-4 text-sm font-medium text-canvas shadow-raised animate-in fade-in slide-in-from-top-2",
                className,
            )}
        >
            <RefreshCw className="size-4" /> Search this area
        </button>
    ) : null;
