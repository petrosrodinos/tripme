import { useEffect, useMemo, useRef, useState, type FC } from "react";
import { useSearchParams } from "react-router-dom";
import { MarkerClusterer, type Renderer } from "@googlemaps/markerclusterer";
import { WifiOff } from "lucide-react";
import { loadGoogleMaps } from "@/lib/google-maps";
import { environments } from "@/config/environments";
import { useMapStore, type MapMarker } from "@/stores/map";
import { useLocationStore, LocationPermissions } from "@/stores/location";
import { useSheetStore } from "@/stores/sheet";
import { useResolvedTheme } from "@/hooks/use-theme";
import { useIsDesktop } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/use-online";
import { categoryStyle } from "@/config/categories";
import { PLACE_PARAM } from "@/routes/routes";
import { buildClusterElement, buildMarkerElement, buildUserElement, buildVirtualElement } from "./marker-elements";
import { OfflineMapCanvas } from "./offline-map-canvas";

/** Stacking of special markers: members above the meeting point, both above places. */
const Z_BY_VARIANT: Partial<Record<NonNullable<MapMarker["variant"]>, number>> = { member: 700, meeting: 650, numbered: 500 };

const DEFAULT_CENTER = { lat: 20, lng: 0 };

type AdvancedMarker = google.maps.marker.AdvancedMarkerElement;

interface Entry {
    marker: AdvancedMarker;
    data: MapMarker;
    signature: string;
}

const signatureOf = (m: MapMarker, hovered: boolean, selected: boolean) =>
    [m.lat, m.lng, m.category, m.variant, m.number, m.favorite, m.saved, m.visited, m.text, m.color, m.stale, m.label, hovered, selected].join("|");

/** Meters per screen pixel at a latitude and zoom (Web Mercator). */
const metersPerPixel = (lat: number, zoom: number) => (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/**
 * The single Google map behind every screen. Pages put markers, routes and circles on it through
 * the map store (`setLayer`), and move the camera with `panTo` / `fitTo`.
 */
export const MapView: FC = () => {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<google.maps.Map | null>(null);
    const libsRef = useRef<Awaited<ReturnType<typeof loadGoogleMaps>> | null>(null);
    const entriesRef = useRef(new Map<string, Entry>());
    const clustererRef = useRef<MarkerClusterer | null>(null);
    const overlaysRef = useRef<{ polylines: google.maps.Polyline[]; circles: google.maps.Circle[] }>({ polylines: [], circles: [] });
    const userRef = useRef<{ marker: AdvancedMarker | null; accuracy: google.maps.Circle | null }>({ marker: null, accuracy: null });
    const virtualRef = useRef<AdvancedMarker | null>(null);
    const [ready, setReady] = useState(false);
    const [failed, setFailed] = useState(false);
    const [zoom, setZoom] = useState<number>(useMapStore.getState().lastZoom ?? 3);

    const theme = useResolvedTheme();
    const online = useOnline();
    const isDesktop = useIsDesktop();
    const [searchParams, setSearchParams] = useSearchParams();
    const selectedPlaceId = searchParams.get(PLACE_PARAM);

    const layers = useMapStore((s) => s.layers);
    const camera = useMapStore((s) => s.camera);
    const hoveredId = useMapStore((s) => s.hoveredId);
    const setViewport = useMapStore((s) => s.setViewport);
    const setHovered = useMapStore((s) => s.setHovered);
    const clickHandler = useMapStore((s) => s.clickHandler);
    const mapType = useMapStore((s) => s.mapType);

    const position = useLocationStore((s) => s.position);
    const compass = useLocationStore((s) => s.compass);
    const permission = useLocationStore((s) => s.permission);
    const virtual = useLocationStore((s) => s.virtual);
    const setFollowing = useLocationStore((s) => s.setFollowing);

    const markers = useMemo(() => {
        const byId = new Map<string, MapMarker>();
        // Later layers win (e.g. route markers over nearby ones).
        Object.values(layers).forEach((l) => l.markers?.forEach((m) => byId.set(m.id, m)));
        return [...byId.values()];
    }, [layers]);

    const openPlace = (placeId: string) => {
        const next = new URLSearchParams(window.location.search);
        next.set(PLACE_PARAM, placeId);
        next.delete("conversation");
        setSearchParams(next);
        if (!isDesktop) useSheetStore.getState().setSnap("half");
    };
    const openPlaceRef = useRef(openPlace);
    openPlaceRef.current = openPlace;
    const clickHandlerRef = useRef(clickHandler);
    clickHandlerRef.current = clickHandler;

    // ── Init (re-created when the colour scheme changes: it is a creation-time option) ──
    useEffect(() => {
        const entries = entriesRef.current; // one Map for the component’s lifetime
        let cancelled = false;
        if (!online && !libsRef.current) {
            setFailed(true);
            return;
        }
        loadGoogleMaps()
            .then((libs) => {
                if (cancelled || !containerRef.current) return;
                libsRef.current = libs;
                const { lastCenter, lastZoom } = useMapStore.getState();
                const loc = useLocationStore.getState();
                const center = lastCenter ?? loc.position ?? loc.virtual ?? DEFAULT_CENTER;
                const map = new libs.maps.Map(containerRef.current, {
                    center,
                    zoom: lastZoom ?? (lastCenter || loc.position || loc.virtual ? 15 : 3),
                    mapId: environments.GOOGLE_MAPS_MAP_ID,
                    disableDefaultUI: true,
                    clickableIcons: false,
                    gestureHandling: "greedy",
                    keyboardShortcuts: true,
                    colorScheme: theme === "dark" ? "DARK" : "LIGHT",
                    backgroundColor: theme === "dark" ? "#23221f" : "#f1ede4",
                });
                mapRef.current = map;
                map.addListener("dragstart", () => {
                    setFollowing(false);
                    const v = useMapStore.getState().viewport;
                    if (v) setViewport({ ...v, movedByUser: true });
                    userMovedRef.current = true;
                });
                map.addListener("zoom_changed", () => setZoom(map.getZoom() ?? 3));
                map.addListener("idle", () => {
                    const c = map.getCenter();
                    const b = map.getBounds();
                    if (!c) return;
                    setViewport({
                        center: { lat: c.lat(), lng: c.lng() },
                        zoom: map.getZoom() ?? 3,
                        bounds: b ? { north: b.getNorthEast().lat(), east: b.getNorthEast().lng(), south: b.getSouthWest().lat(), west: b.getSouthWest().lng() } : null,
                        movedByUser: userMovedRef.current,
                    });
                });
                map.addListener("click", (e: google.maps.MapMouseEvent) => {
                    if (e.latLng && clickHandlerRef.current) clickHandlerRef.current({ lat: e.latLng.lat(), lng: e.latLng.lng() });
                });
                clustererRef.current = new MarkerClusterer({ map, renderer: clusterRenderer, onClusterClick: (_e, cluster, m) => m.fitBounds(cluster.bounds!, 80) });
                setFailed(false);
                setReady(true);
            })
            .catch(() => !cancelled && setFailed(true));
        return () => {
            cancelled = true;
            clustererRef.current?.clearMarkers();
            clustererRef.current = null;
            entries.forEach((e) => (e.marker.map = null));
            entries.clear();
            overlaysRef.current.polylines.forEach((p) => p.setMap(null));
            overlaysRef.current.circles.forEach((c) => c.setMap(null));
            overlaysRef.current = { polylines: [], circles: [] };
            if (userRef.current.marker) userRef.current.marker.map = null;
            userRef.current.accuracy?.setMap(null);
            userRef.current = { marker: null, accuracy: null };
            if (virtualRef.current) virtualRef.current.map = null;
            virtualRef.current = null;
            mapRef.current = null;
            setReady(false);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [theme, online && failed]);

    const userMovedRef = useRef(false);

    // ── Map style: styled roadmap, or Earth-style satellite imagery (hybrid keeps labels) with a tilted 3D view ──
    useEffect(() => {
        const map = mapRef.current;
        if (!ready || !map) return;
        const satellite = mapType === "satellite";
        map.setMapTypeId(satellite ? "hybrid" : "roadmap");
        map.setTilt(satellite ? 45 : 0);
        if (!satellite) map.setHeading(0);
    }, [mapType, ready]);

    // ── Markers (diffed by id) ──
    useEffect(() => {
        const map = mapRef.current;
        const libs = libsRef.current;
        if (!ready || !map || !libs) return;
        const entries = entriesRef.current;
        const wanted = new Set(markers.map((m) => m.id));
        const clusterer = clustererRef.current!;
        let clusterChanged = false;

        entries.forEach((entry, id) => {
            if (!wanted.has(id)) {
                if (entry.data.cluster) {
                    clusterer.removeMarker(entry.marker, true);
                    clusterChanged = true;
                } else entry.marker.map = null;
                entries.delete(id);
            }
        });

        for (const m of markers) {
            const selected = !!m.placeId && m.placeId === selectedPlaceId;
            const hovered = hoveredId === m.id || (!!m.placeId && hoveredId === m.placeId);
            const signature = signatureOf(m, hovered, selected);
            const existing = entries.get(m.id);
            if (existing && existing.signature === signature) continue;
            const content = buildMarkerElement(m, { hovered, selected });
            if (existing) {
                existing.marker.content = content;
                existing.marker.position = { lat: m.lat, lng: m.lng };
                existing.marker.zIndex = selected ? 1000 : hovered ? 900 : (Z_BY_VARIANT[m.variant ?? "default"] ?? null);
                existing.marker.title = m.label;
                existing.signature = signature;
                existing.data = m;
                continue;
            }
            const marker = new libs.marker.AdvancedMarkerElement({
                position: { lat: m.lat, lng: m.lng },
                content,
                title: m.label,
                gmpClickable: !!m.placeId || !!m.onClick,
                zIndex: selected ? 1000 : (Z_BY_VARIANT[m.variant ?? "default"] ?? null),
            });
            if (m.placeId || m.onClick) {
                const placeId = m.placeId;
                marker.addListener("click", () => (placeId ? openPlaceRef.current(placeId) : entries.get(m.id)?.data.onClick?.()));
                content.addEventListener("mouseenter", () => setHovered(m.id));
                content.addEventListener("mouseleave", () => setHovered(null));
            }
            if (m.cluster && !selected) {
                clusterer.addMarker(marker, true);
                clusterChanged = true;
            } else marker.map = map;
            entries.set(m.id, { marker, data: m, signature });
        }
        if (clusterChanged) clusterer.render();
    }, [markers, ready, selectedPlaceId, hoveredId, setHovered]);

    // ── Polylines & circles ──
    useEffect(() => {
        const map = mapRef.current;
        const libs = libsRef.current;
        if (!ready || !map || !libs) return;
        overlaysRef.current.polylines.forEach((p) => p.setMap(null));
        overlaysRef.current.circles.forEach((c) => c.setMap(null));
        const polylines: google.maps.Polyline[] = [];
        const circles: google.maps.Circle[] = [];
        const lat = map.getCenter()?.lat() ?? 0;
        for (const layer of Object.values(layers)) {
            for (const line of layer.polylines ?? []) {
                if (line.kind === "corridor") {
                    const px = Math.min(400, Math.max(6, ((line.corridorMeters ?? 300) * 2) / metersPerPixel(lat, zoom)));
                    polylines.push(new libs.maps.Polyline({ map, path: line.path, strokeColor: "#cc785c", strokeOpacity: 0.16, strokeWeight: px, zIndex: 1, clickable: false }));
                } else if (line.kind === "alternative") {
                    const casing = new libs.maps.Polyline({ map, path: line.path, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 9, zIndex: 2, clickable: !!line.onClick });
                    const alt = new libs.maps.Polyline({ map, path: line.path, strokeColor: "#9a978f", strokeOpacity: 1, strokeWeight: 5, zIndex: 3, clickable: !!line.onClick });
                    if (line.onClick) [casing, alt].forEach((p) => p.addListener("click", line.onClick!));
                    polylines.push(casing, alt);
                } else if (line.kind === "travelled") {
                    polylines.push(new libs.maps.Polyline({ map, path: line.path, strokeColor: "#9a978f", strokeOpacity: 0.9, strokeWeight: 6, zIndex: 5, clickable: false }));
                } else {
                    polylines.push(new libs.maps.Polyline({ map, path: line.path, strokeColor: "#ffffff", strokeOpacity: 1, strokeWeight: 10, zIndex: 4, clickable: false }));
                    polylines.push(new libs.maps.Polyline({ map, path: line.path, strokeColor: "#cc785c", strokeOpacity: 1, strokeWeight: 6, zIndex: 4, clickable: false }));
                }
            }
            for (const c of layer.circles ?? []) {
                circles.push(new libs.maps.Circle({ map, center: c.center, radius: c.radius, strokeColor: "#cc785c", strokeWeight: 2, strokeOpacity: 1, fillColor: "#cc785c", fillOpacity: 0.08, clickable: false }));
            }
        }
        overlaysRef.current = { polylines, circles };
    }, [layers, ready, zoom]);

    // ── User location (blue dot, accuracy circle, heading cone) ──
    useEffect(() => {
        const map = mapRef.current;
        const libs = libsRef.current;
        if (!ready || !map || !libs) return;
        const show = permission === LocationPermissions.GRANTED && position;
        if (!show) {
            if (userRef.current.marker) userRef.current.marker.map = null;
            userRef.current.accuracy?.setMap(null);
            userRef.current = { marker: null, accuracy: null };
            return;
        }
        const heading = position.heading ?? compass;
        const content = buildUserElement(heading);
        if (!userRef.current.marker) {
            userRef.current.marker = new libs.marker.AdvancedMarkerElement({ map, position, content, zIndex: 800 });
            userRef.current.accuracy = new libs.maps.Circle({
                map,
                center: position,
                radius: position.accuracy,
                strokeColor: "#1a73e8",
                strokeOpacity: 0.35,
                strokeWeight: 1,
                fillColor: "#1a73e8",
                fillOpacity: 0.13,
                clickable: false,
            });
        } else {
            userRef.current.marker.position = position;
            userRef.current.marker.content = content;
            userRef.current.accuracy?.setCenter(position);
            userRef.current.accuracy?.setRadius(position.accuracy);
        }
    }, [position, compass, permission, ready]);

    // ── Virtual location pin (location off) ──
    useEffect(() => {
        const map = mapRef.current;
        const libs = libsRef.current;
        if (!ready || !map || !libs) return;
        const show = virtual && !(permission === LocationPermissions.GRANTED && position);
        if (!show) {
            if (virtualRef.current) virtualRef.current.map = null;
            virtualRef.current = null;
            return;
        }
        if (!virtualRef.current) virtualRef.current = new libs.marker.AdvancedMarkerElement({ map, position: virtual, content: buildVirtualElement(), zIndex: 700 });
        else virtualRef.current.position = virtual;
    }, [virtual, permission, position, ready]);

    // ── Camera commands ──
    useEffect(() => {
        const map = mapRef.current;
        const libs = libsRef.current;
        if (!ready || !map || !libs || !camera) return;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (camera.type === "zoom") {
            map.setZoom((map.getZoom() ?? 3) + camera.delta);
            return;
        }
        userMovedRef.current = false;
        if (camera.type === "pan") {
            if (camera.zoom != null && Math.abs((map.getZoom() ?? 0) - camera.zoom) > 0.5) map.setZoom(camera.zoom);
            if (reduce) map.setCenter(camera.center);
            else map.panTo(camera.center);
        } else {
            const bounds = new google.maps.LatLngBounds();
            camera.points.forEach((p) => bounds.extend(p));
            const desktop = window.matchMedia("(min-width: 768px)").matches;
            const sheet = desktop ? 0 : Math.round(window.innerHeight * 0.5);
            map.fitBounds(bounds, { top: desktop ? 80 : 90, bottom: desktop ? 60 : sheet + 24, left: 40, right: desktop ? 80 : 40 });
            if (camera.points.length === 1) map.setZoom(16);
        }
    }, [camera, ready]);

    if (failed) return <OfflineMapCanvas markers={markers} onOpenPlace={(id) => openPlaceRef.current(id)} />;

    return (
        <>
            <div className="absolute inset-0">
                <div ref={containerRef} className="size-full" role="application" aria-label="Map" />
            </div>
            {!online && ready && (
                <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-md bg-surface-raised px-3 py-1.5 caption text-ink shadow-raised">
                    <WifiOff className="mr-1 inline size-3.5 align-[-2px]" /> Map tiles need a connection
                </div>
            )}
        </>
    );
};

/** Clusters use the dominant category colour with a white count (DESIGN.MD). */
const clusterRenderer: Renderer = {
    render: ({ count, position, markers }, _stats, map) => {
        const counts = new Map<string, number>();
        markers.forEach((m) => {
            const el = (m as google.maps.marker.AdvancedMarkerElement).content as HTMLElement | null;
            const color = (el?.querySelector(".tm-pin") as HTMLElement | null)?.style.background || categoryStyle("OTHER").color;
            counts.set(color, (counts.get(color) ?? 0) + 1);
        });
        const color = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? categoryStyle("OTHER").color;
        return new google.maps.marker.AdvancedMarkerElement({ map, position, content: buildClusterElement(count, color), zIndex: 400 + count });
    },
};
