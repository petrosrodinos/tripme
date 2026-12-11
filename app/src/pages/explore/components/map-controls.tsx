import { useState, type FC } from "react";
import { Globe, Layers, X, Locate, Map as MapIcon, LocateFixed, LocateOff, Minus, Plus, RefreshCw, SlidersHorizontal } from "lucide-react";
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

/** Phones: one toggle button that fans the other map buttons out above it. Desktop: always-visible stack. */
export const ExploreFabs: FC<{ onFilters: () => void; filtersActive: boolean }> = ({ onFilters, filtersActive }) => {
    const [open, setOpen] = useState(false);
    return (
        <MapFabs>
            <div
                className={cn(
                    "absolute bottom-full right-0 mb-3 flex origin-bottom-right flex-col gap-3 transition-[opacity,transform] duration-200 ease-standard",
                    "md:pointer-events-auto md:static md:mb-0 md:translate-y-0 md:scale-100 md:opacity-100",
                    open ? "translate-y-0 scale-100 opacity-100" : "pointer-events-none translate-y-3 scale-90 opacity-0",
                )}
            >
                <div className="md:hidden">
                    <MapFab
                        label="Filters"
                        onClick={() => {
                            setOpen(false);
                            onFilters();
                        }}
                        badge={filtersActive}
                    >
                        <SlidersHorizontal className="size-5" />
                    </MapFab>
                </div>
                <MapStyleFab />
                <RecenterFab />
            </div>
            <div className="md:hidden">
                <MapFab label={open ? "Close map options" : "Map options"} onClick={() => setOpen((o) => !o)} active={open} badge={!open && filtersActive}>
                    <span className="relative grid size-5 place-items-center">
                        <Layers className={cn("absolute size-5 transition-[opacity,transform] duration-200", open ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100")} />
                        <X className={cn("absolute size-5 transition-[opacity,transform] duration-200", open ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0")} />
                    </span>
                </MapFab>
            </div>
        </MapFabs>
    );
};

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
