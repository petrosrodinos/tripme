import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { LatLng, PlaceCategory } from "@/features/places/interfaces/places.interfaces";

const STORE_KEY = "tripme-map";

/** "roadmap" = the styled map; "satellite" = Earth-style imagery (labels on, tilted 3D view). */
export type MapType = "roadmap" | "satellite";

/** "member": a travel-group member (avatar with initials; category is OTHER). */
/** "partner": an agency's partner place (pin with a star; opens the trip's extras via onClick). */
export type MarkerVariant = "default" | "numbered" | "origin" | "destination" | "member" | "meeting" | "partner";

export interface MapMarker {
    id: string;
    /** Place opened in the place sheet when the marker is clicked. */
    placeId?: string;
    lat: number;
    lng: number;
    category: PlaceCategory;
    label: string;
    variant?: MarkerVariant;
    number?: number;
    favorite?: boolean;
    saved?: boolean;
    visited?: boolean;
    /** Clustered when zoomed out (nearby results). */
    cluster?: boolean;
    /** Text for markers like origin "A" / destination "B", or a member's initials. */
    text?: string;
    /** Member markers: avatar colour, and faded when the position is old. */
    color?: string;
    stale?: boolean;
    /** Clicked when there is no place to open (e.g. a partner place opens the trip's extras). */
    onClick?: () => void;
}

export interface MapPolyline {
    id: string;
    path: LatLng[];
    kind: "route" | "alternative" | "corridor" | "travelled";
    corridorMeters?: number;
    onClick?: () => void;
}

export interface MapCircle {
    id: string;
    center: LatLng;
    radius: number;
}

export interface MapLayer {
    markers?: MapMarker[];
    polylines?: MapPolyline[];
    circles?: MapCircle[];
}

export type CameraCommand =
    | { type: "pan"; center: LatLng; zoom?: number; nonce: number }
    | { type: "fit"; points: LatLng[]; nonce: number }
    | { type: "zoom"; delta: number; nonce: number };

export interface MapViewport {
    center: LatLng;
    zoom: number;
    bounds: { north: number; south: number; east: number; west: number } | null;
    /** True after the user pans or zooms by hand (drives "Search this area"). */
    movedByUser: boolean;
}

interface MapState {
    layers: Record<string, MapLayer>;
    camera: CameraCommand | null;
    viewport: MapViewport | null;
    hoveredId: string | null;
    /** Tap on the map background (e.g. set a virtual location while location is off). */
    clickHandler: ((point: LatLng) => void) | null;
    /** Persisted last camera so the map reopens where the user left it. */
    lastCenter: LatLng | null;
    lastZoom: number | null;
    mapType: MapType;
    setMapType: (mapType: MapType) => void;
    setLayer: (owner: string, layer: MapLayer) => void;
    clearLayer: (owner: string) => void;
    panTo: (center: LatLng, zoom?: number) => void;
    fitTo: (points: LatLng[]) => void;
    zoomBy: (delta: number) => void;
    setViewport: (viewport: MapViewport) => void;
    setHovered: (id: string | null) => void;
    setClickHandler: (handler: ((point: LatLng) => void) | null) => void;
}

let nonce = 0;

export const useMapStore = create<MapState>()(
    devtools(
        persist(
            (set) => ({
                layers: {},
                camera: null,
                viewport: null,
                hoveredId: null,
                clickHandler: null,
                lastCenter: null,
                lastZoom: null,
                mapType: "roadmap",
                setMapType: (mapType) => set({ mapType }),
                setLayer: (owner, layer) => set((s) => ({ layers: { ...s.layers, [owner]: layer } })),
                clearLayer: (owner) =>
                    set((s) => {
                        if (!s.layers[owner]) return s;
                        const layers = { ...s.layers };
                        delete layers[owner];
                        return { layers };
                    }),
                panTo: (center, zoom) => set({ camera: { type: "pan", center, zoom, nonce: ++nonce } }),
                fitTo: (points) => points.length && set({ camera: { type: "fit", points, nonce: ++nonce } }),
                zoomBy: (delta) => set({ camera: { type: "zoom", delta, nonce: ++nonce } }),
                setViewport: (viewport) => set({ viewport, lastCenter: viewport.center, lastZoom: viewport.zoom }),
                setHovered: (hoveredId) => set({ hoveredId }),
                setClickHandler: (clickHandler) => set({ clickHandler }),
            }),
            { name: STORE_KEY, partialize: (s) => ({ lastCenter: s.lastCenter, lastZoom: s.lastZoom, mapType: s.mapType }) },
        ),
        { name: STORE_KEY },
    ),
);

export const getMapStoreState = () => useMapStore.getState();

