import { useRef, type FC } from "react";
import { onListKeyDown } from "@/lib/list-keyboard";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CloudOff, Map, Sunset, Telescope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { PlaceRow, CategoryMeta, RatingMeta, HeartButton } from "@/components/places/place-row";
import { OpenStatus } from "@/components/places/open-status";
import { SourceBadge } from "@/components/places/category-chip";
import type { PoiListItem } from "@/features/places/interfaces/places.interfaces";
import type { SavedPlace } from "@/features/lists/interfaces/lists.interfaces";
import { useToggleFavorite } from "@/features/lists/hooks/use-favorite";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { formatDistance, formatRadius, walkingMinutes } from "@/lib/format";
import { goldenHourIn } from "@/lib/sun";
import { openPlaceSheet } from "@/lib/open-place";
import { useMapStore } from "@/stores/map";
import type { Unit } from "@/features/users/interfaces/users.interfaces";

export const RowSkeletons: FC<{ count?: number }> = ({ count = 4 }) => (
    <div aria-busy="true" aria-label="Loading places">
        {Array.from({ length: count }, (_, i) => (
            <div key={i} className="flex gap-3 border-b border-hairline-soft px-4 py-3 md:pl-6">
                <Skeleton className="size-16 rounded-[10px]" />
                <div className="flex flex-1 flex-col gap-2 pt-0.5">
                    <Skeleton className="h-3.5 w-[70%]" />
                    <Skeleton className="h-3 w-1/2" />
                    <Skeleton className="h-3 w-3/5" />
                </div>
            </div>
        ))}
    </div>
);


interface NearbyRowProps {
    place: PoiListItem;
    saved: SavedPlace | undefined;
    units: Unit;
    hovered: boolean;
}

export const NearbyRow: FC<NearbyRowProps> = ({ place: p, saved, units, hovered }) => {
    const [, setSearchParams] = useSearchParams();
    const setHovered = useMapStore((s) => s.setHovered);
    const toggleFavorite = useToggleFavorite();
    const golden = p.category === "VIEWPOINT" ? goldenHourIn(p) : null;
    return (
        <PlaceRow

            name={p.name}
            category={p.category}
            thumbnailUrl={p.thumbnail_url}
            hovered={hovered}
            onOpen={() => openPlaceSheet(setSearchParams, p.id)}
            onHover={(h) => setHovered(h ? p.id : null)}
            meta={[
                <>
                    <CategoryMeta category={p.category} label={getPlaceCategoryLabel(p.category)} /> · {formatDistance(p.distance_m, units)} · {walkingMinutes(p.distance_m)} min walk
                </>,
                <span className="inline-flex flex-wrap items-center gap-x-1">
                    {p.rating != null && (
                        <>
                            <RatingMeta rating={p.rating} count={p.rating_count} /> ·
                        </>
                    )}
                    <OpenStatus state={p.open_state} hoursKnown={p.hours_known} />
                    {p.wikipedia_only && <SourceBadge />}
                </span>,
                golden != null ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#b86e00] dark:text-[#e8a33d]">
                        <Sunset className="size-3.5" /> {golden === 0 ? "Golden hour now" : `Golden hour in ${golden} min`}
                    </span>
                ) : null,
            ]}
            trailing={
                <HeartButton
                    name={p.name}
                    saved={!!saved?.is_favorite}
                    onToggle={() => toggleFavorite({ place_id: p.id, name: p.name, category: p.category, lat: p.lat, lng: p.lng, thumbnail_url: p.thumbnail_url }, !!saved?.is_favorite)}
                />
            }
        />
    );
};

interface NearbyListProps {
    items: PoiListItem[];
    savedById: Map<string, SavedPlace>;
    loading: boolean;
    error: Error | null;
    hasCenter: boolean;
    radius: number;
    units: Unit;
    offline?: boolean;
    degraded?: string[];
    onWiden: (radius: number) => void;
    onRetry: () => void;
}

export const NearbyList: FC<NearbyListProps> = ({ items, savedById, loading, error, hasCenter, radius, units, offline, degraded, onWiden, onRetry }) => {
    const hoveredId = useMapStore((s) => s.hoveredId);
    const listRef = useRef<HTMLDivElement>(null);

    if (!hasCenter)
        return <EmptyState icon={Map} title="Where are you exploring?" description="Turn on location, search for a place, or tap the map to explore around a point." />;
    if (loading && !items.length) return <RowSkeletons />;
    if (error && !items.length)
        return (
            <EmptyState
                icon={AlertTriangle}
                title="Couldn't load nearby places"
                description={error.message}
                action={
                    <Button variant="secondary" onClick={onRetry}>
                        Try again
                    </Button>
                }
            />
        );
    if (!items.length) {
        const wider = radius < 5000 ? 5000 : radius < 10000 ? 10000 : null;
        return (
            <EmptyState
                icon={Telescope}
                title={`Nothing notable within ${formatRadius(radius, units)}`}
                description={wider ? "Try a wider radius, or add more categories." : "Try adding more categories."}
                action={
                    wider && (
                        <Button className="min-w-[200px]" onClick={() => onWiden(wider)}>
                            Try {formatRadius(wider, units)}
                        </Button>
                    )
                }
            />
        );
    }

    return (
        <div ref={listRef} onKeyDown={onListKeyDown} role="list" aria-label="Nearby places">
            {offline && (
                <div className="mx-4 mb-1 flex items-center gap-2 rounded-md bg-surface-card px-3 py-2 text-sm text-body md:ml-6">
                    <CloudOff className="size-4 text-info" /> Showing places from your offline pack
                </div>
            )}
            {!!degraded?.length && !offline && (
                <div className="mx-4 mb-1 flex items-center gap-2 rounded-md bg-surface-card px-3 py-2 text-sm text-body md:ml-6">
                    <AlertTriangle className="size-4 text-warning" /> Some sources are unavailable — results may be incomplete.
                </div>
            )}
            {items.map((p) => (
                <div role="listitem" key={p.id}>
                    <NearbyRow place={p} saved={savedById.get(p.id)} units={units} hovered={hoveredId === p.id} />
                </div>
            ))}
            <div className="flex items-center gap-1.5 px-4 pb-4 pt-5 caption text-muted-text md:pl-6">
                <Map className="size-3.5" /> Place data © Google · Wikipedia (CC BY-SA) · Wikidata
            </div>
        </div>
    );
};
