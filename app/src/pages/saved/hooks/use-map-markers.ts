import { useEffect, useRef } from "react";
import { useMapStore, type MapMarker } from "@/stores/map";

/**
 * Shows a screen's places on the shared map and fits the camera to them once per `fitKey`
 * (e.g. when a list first loads). Clears the layer on unmount.
 */
export const useMapMarkers = (owner: string, markers: MapMarker[], fitKey: string | null) => {
    const setLayer = useMapStore((s) => s.setLayer);
    const clearLayer = useMapStore((s) => s.clearLayer);
    const fitted = useRef<string | null>(null);

    useEffect(() => {
        setLayer(owner, { markers });
    }, [owner, markers, setLayer]);

    useEffect(
        () => () => {
            clearLayer(owner);
            useMapStore.getState().setHovered(null);
        },
        [owner, clearLayer],
    );

    useEffect(() => {
        if (!fitKey || fitted.current === fitKey || !markers.length) return;
        fitted.current = fitKey;
        useMapStore.getState().fitTo(markers.map((m) => ({ lat: m.lat, lng: m.lng })));
    }, [fitKey, markers]);
};
