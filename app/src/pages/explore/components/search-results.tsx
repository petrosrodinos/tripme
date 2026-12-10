import type { FC } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, SearchX } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PlaceRow, CategoryMeta } from "@/components/places/place-row";
import { useSearchPlaces } from "@/features/places/hooks/use-places";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useOnline } from "@/hooks/use-online";
import { useMapStore } from "@/stores/map";
import { useActiveLocation } from "@/stores/location";
import { formatDistance } from "@/lib/format";
import { openPlaceSheet } from "@/lib/open-place";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import { RowSkeletons } from "./nearby-list";
import { onListKeyDown } from "@/lib/list-keyboard";

/** Text search biased to the current map area (§3.14). Selecting a result centres the map and opens it. */
export const SearchResults: FC<{ q: string; lang: string; units: Unit }> = ({ q, lang, units }) => {
    const debounced = useDebouncedValue(q, 300);
    const viewport = useMapStore((s) => s.viewport);
    const active = useActiveLocation();
    const panTo = useMapStore((s) => s.panTo);
    const online = useOnline();
    const [, setSearchParams] = useSearchParams();
    const near = viewport?.center ?? active;
    const { data, isLoading, isFetching, error } = useSearchPlaces(debounced, lang, near);

    if (!online) return <EmptyState icon={AlertTriangle} title="Search needs a connection" description="Your saved places and offline packs are still available." />;
    if (debounced.trim().length < 2) return <p className="px-4 py-6 text-center text-body text-muted-text md:px-6">Type at least 2 letters to search.</p>;
    if ((isLoading || (isFetching && !data)) && !data) return <RowSkeletons count={3} />;
    if (error) return <EmptyState icon={AlertTriangle} title="Search failed" description={error.message} />;
    if (!data?.length) return <EmptyState icon={SearchX} title="No places match your search" description="Try another name." />;

    return (
        <div role="list" aria-label="Search results" onKeyDown={onListKeyDown}>
            {data.map((r) => (
                <div role="listitem" key={r.id}>
                    <PlaceRow
                        name={r.name}
                        category={r.category}
                        thumbnailUrl={r.thumbnail_url}
                        meta={[
                            <>
                                <CategoryMeta category={r.category} label={getPlaceCategoryLabel(r.category)} />
                                {r.distance_m != null && active && <> · {formatDistance(r.distance_m, units)}</>}
                            </>,
                            r.address,
                        ]}
                        onOpen={() => {
                            panTo({ lat: r.lat, lng: r.lng }, 16);
                            openPlaceSheet(setSearchParams, r.id);
                        }}
                    />
                </div>
            ))}
            <p className="px-4 pb-4 pt-5 caption text-muted-text md:pl-6">Search by Google · Place data © Google</p>
        </div>
    );
};
