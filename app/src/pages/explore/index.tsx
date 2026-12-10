import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDownUp, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Routes } from "@/routes/routes";
import { MapOverlay, MapTop } from "@/components/layout/map-overlay";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { Button } from "@/components/ui/button";
import { useExplore, useExploreFilters } from "@/features/places/hooks/use-explore";
import { useMe } from "@/features/users/hooks/use-users";
import { useExploreStore } from "@/stores/explore";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { useMapStore, type MapMarker } from "@/stores/map";
import { useSheetStore } from "@/stores/sheet";
import { requestLocation } from "@/hooks/use-location-tracking";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { distanceMeters } from "@/lib/geo";
import { formatRadius } from "@/lib/format";
import { getNearbySortLabel } from "@/config/constants/dropdowns/places/nearby-sort-form.options";
import { SIGHT_CATEGORIES } from "@/features/places/interfaces/places.interfaces";
import { SearchBox } from "./components/search-box";
import { NearbyList } from "./components/nearby-list";
import { SearchResults } from "./components/search-results";
import { CategoryChips, FiltersSheet, MoreFiltersMenu, RadiusControl, SortMenu } from "./components/explore-filters";
import { ExploreFabs, SearchAreaPill, ZoomControls } from "./components/map-controls";
import { WeatherBanner, WeatherChip } from "./components/weather-chip";
import { LocationBanner } from "./components/location-banner";
import { Intro } from "./components/intro";

const LAYER = "explore";
const M_PER_DEG = 111_320;

/** Explore: nearby places on the shared map and in the panel / bottom sheet (§3.2–3.3, §3.10, §3.14). */
/** "Plan my day" entry point in the Explore sheet header (§3.9). */
const PlanMyDayButton = () => (
    <Button asChild variant="ghost" size="sm" className="gap-1.5 text-primary">
        <Link to={Routes.routes.day_plan} aria-label="Plan my day">
            <Sparkles className="size-3.5" />
            <span className="md:hidden">Plan my day</span>
        </Link>
    </Button>
);

export default function ExplorePage() {
    usePageMetadata({ title: "Explore" });
    useSheetSnap("half");
    const explore = useExplore();
    const { isDefault } = useExploreFilters();
    const { items, savedById, nearby, center, radius, sort, selectedCategories, indoorOnly, prefs, weather } = explore;
    const units = prefs.units;
    const q = useExploreStore((s) => s.q);
    const searching = q.trim().length > 0;
    const setRadius = useExploreStore((s) => s.setRadius);
    const setIndoorOnly = useExploreStore((s) => s.setIndoorOnly);
    const setAreaCenter = useExploreStore((s) => s.setAreaCenter);
    const permission = useLocationStore((s) => s.permission);
    const viewport = useMapStore((s) => s.viewport);
    const setLayer = useMapStore((s) => s.setLayer);
    const clearLayer = useMapStore((s) => s.clearLayer);
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [ringUntil, setRingUntil] = useState(0);
    const [introClosed, setIntroClosed] = useState(false);
    const me = useMe();
    const panelSearchRef = useRef<HTMLInputElement>(null);

    // Location already allowed in this browser (e.g. new device after the intro): start without prompting.
    useEffect(() => {
        if (permission === LocationPermissions.GRANTED || !navigator.permissions) return;
        navigator.permissions
            .query({ name: "geolocation" })
            .then((status) => status.state === "granted" && requestLocation())
            .catch(() => undefined);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Location off: tapping the map sets the point to explore around (virtual location).
    useEffect(() => {
        const setClickHandler = useMapStore.getState().setClickHandler;
        if (permission === LocationPermissions.GRANTED) {
            setClickHandler(null);
            return;
        }
        setClickHandler((point) => {
            useLocationStore.getState().setVirtual({ ...point, label: null });
            useExploreStore.getState().setAreaCenter(null);
            useMapStore.getState().panTo(point);
        });
        return () => setClickHandler(null);
    }, [permission]);

    // First centre for a virtual location.
    const virtual = useLocationStore((s) => s.virtual);
    useEffect(() => {
        if (virtual && permission !== LocationPermissions.GRANTED) useMapStore.getState().panTo(virtual, Math.max(useMapStore.getState().viewport?.zoom ?? 15, 14));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [virtual?.lat, virtual?.lng]);

    // Markers + radius ring on the shared map.
    useEffect(() => {
        const markers: MapMarker[] = items.map((p) => {
            const saved = savedById.get(p.id);
            return {
                id: p.id,
                placeId: p.id,
                lat: p.lat,
                lng: p.lng,
                category: p.category,
                label: p.name,
                variant: "default",
                favorite: !!saved?.is_favorite,
                saved: !!saved && !saved.is_favorite && saved.list_ids.length > 0,
                cluster: true,
            };
        });
        const showRing = center && Date.now() < ringUntil;
        setLayer(LAYER, { markers, circles: showRing ? [{ id: "radius", center, radius }] : [] });
    }, [items, savedById, center, radius, ringUntil, setLayer]);
    useEffect(() => () => clearLayer(LAYER), [clearLayer]);
    useEffect(() => {
        if (!ringUntil) return;
        const t = setTimeout(() => setRingUntil(0), Math.max(0, ringUntil - Date.now()) + 50);
        return () => clearTimeout(t);
    }, [ringUntil]);

    const changeRadius = (r: number) => {
        setRadius(r);
        setRingUntil(Date.now() + 2200);
        if (center) {
            const dLat = r / M_PER_DEG;
            const dLng = r / (M_PER_DEG * Math.cos((center.lat * Math.PI) / 180));
            useMapStore.getState().fitTo([
                { lat: center.lat + dLat, lng: center.lng + dLng },
                { lat: center.lat - dLat, lng: center.lng - dLng },
            ]);
        }
    };

    // "/" focuses search (§5.2).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "/" || e.metaKey || e.ctrlKey) return;
            const t = e.target as HTMLElement;
            if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
            e.preventDefault();
            const desktop = window.matchMedia("(min-width: 768px)").matches;
            (desktop ? panelSearchRef.current : (document.getElementById("search-map") as HTMLInputElement | null))?.focus();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);

    const showAreaPill = useMemo(() => {
        if (searching || !viewport?.movedByUser || !center) return false;
        return distanceMeters(viewport.center, center) > Math.max(200, radius * 0.3);
    }, [searching, viewport, center, radius]);

    const searchArea = () => {
        if (!viewport) return;
        setAreaCenter(viewport.center);
        useMapStore.getState().setViewport({ ...viewport, movedByUser: false });
        if (window.matchMedia("(max-width: 767px)").matches && useSheetStore.getState().snap === "peek") useSheetStore.getState().setSnap("half");
    };

    const count = items.length;
    const countLabel = searching ? `Results for “${q.trim()}”` : nearby.isLoading && !count ? "Finding places…" : `${count} place${count === 1 ? "" : "s"} nearby`;
    const chipCategories = [...SIGHT_CATEGORIES, "FOOD" as const];

    const list = searching ? (
        <SearchResults q={q} lang={prefs.language} units={units} />
    ) : (
        <NearbyList
            items={items}
            savedById={savedById}
            loading={nearby.isLoading || (nearby.isFetching && !nearby.data)}
            error={nearby.error}
            hasCenter={!!center}
            radius={radius}
            units={units}
            offline={nearby.data?.meta.offline}
            degraded={nearby.data?.meta.degraded}
            onWiden={changeRadius}
            onRetry={() => void nearby.refetch()}
        />
    );

    return (
        <>
            {/* Desktop / tablet panel header */}
            <div className="hidden flex-none px-6 pb-3 pt-5 md:block">
                <SearchBox variant="panel" ref={panelSearchRef} />
                {!searching && (
                    <>
                        <div className="mt-3">
                            <CategoryChips selected={selectedCategories} />
                        </div>
                        <div className="mt-3">
                            <RadiusControl radius={radius} units={units} onChange={changeRadius} />
                        </div>
                    </>
                )}
                <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="title-sm min-w-0 truncate" aria-live="polite">
                        {countLabel}
                    </span>
                    {!searching && (
                        <div className="-mr-2 flex flex-none items-center">
                            <PlanMyDayButton />
                            <MoreFiltersMenu />
                            <SortMenu sort={sort} />
                        </div>
                    )}
                </div>
            </div>

            {/* Phone sheet header */}
            <div className="flex-none md:hidden">
                <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-0.5">
                    <div className="min-w-0">
                        <div className="title-sm truncate" aria-live="polite">
                            {countLabel}
                        </div>
                        {!searching && (
                            <div className="caption text-muted-text">
                                Within {formatRadius(radius, units)} · {getNearbySortLabel(sort)}
                                {indoorOnly && " · Indoor"}
                            </div>
                        )}
                    </div>
                    {!searching && (
                        <div className="flex flex-none items-center gap-2">
                            <PlanMyDayButton />
                            <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)} className="gap-1.5">
                                <ArrowDownUp className="size-3.5" /> Sort
                            </Button>
                        </div>
                    )}
                </div>
                {!searching && <CategoryChips selected={selectedCategories} categories={chipCategories} scroll />}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{list}</div>

            <MapOverlay>
                <MapTop>
                    <div className="pointer-events-auto md:hidden">
                        <SearchBox variant="map" />
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                        <WeatherChip forecast={weather.data} loading={weather.isLoading} point={center} units={units} />
                    </div>
                    <LocationBanner />
                    <WeatherBanner forecast={weather.data} indoorOnly={indoorOnly} onToggleIndoor={() => setIndoorOnly(!indoorOnly)} />
                    <SearchAreaPill visible={showAreaPill} onClick={searchArea} className="md:absolute md:left-1/2 md:top-0 md:-translate-x-1/2" />
                </MapTop>
                <ExploreFabs onFilters={() => setFiltersOpen(true)} filtersActive={!isDefault} />
                <ZoomControls />
            </MapOverlay>

            <FiltersSheet
                open={filtersOpen}
                onOpenChange={setFiltersOpen}
                categories={selectedCategories}
                radius={radius}
                sort={sort}
                units={units}
                count={count}
                onRadius={changeRadius}
            />

            {me.isSuccess && !me.data.preferences.intro_completed && !introClosed && <Intro onDone={() => setIntroClosed(true)} />}
        </>
    );
}
