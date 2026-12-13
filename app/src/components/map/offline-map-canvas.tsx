import { useMemo, type FC } from "react";
import { WifiOff } from "lucide-react";
import { useLocationStore } from "@/stores/location";
import { useMapStore, type MapMarker } from "@/stores/map";
import { categoryStyle } from "@/config/categories";
import { cn } from "@/lib/utils";

interface OfflineMapCanvasProps {
    markers: MapMarker[];
    onOpenPlace: (placeId: string) => void;
}

/**
 * Without a connection there are no map tiles: markers are drawn on a plain background,
 * positioned by their coordinates around the current position (§3.13).
 */
export const OfflineMapCanvas: FC<OfflineMapCanvasProps> = ({ markers, onOpenPlace }) => {
    const position = useLocationStore((s) => s.position);
    const virtual = useLocationStore((s) => s.virtual);
    const lastCenter = useMapStore((s) => s.lastCenter);
    const center = position ?? virtual ?? lastCenter;

    const placed = useMemo(() => {
        if (!center || !markers.length) return [];
        const pts = markers.map((m) => ({ m, dx: (m.lng - center.lng) * Math.cos((center.lat * Math.PI) / 180), dy: m.lat - center.lat }));
        const span = Math.max(0.002, ...pts.map((p) => Math.max(Math.abs(p.dx), Math.abs(p.dy))));
        return pts.map((p) => ({ ...p, x: 50 + (p.dx / span) * 42, y: 50 - (p.dy / span) * 42 }));
    }, [markers, center]);

    return (
        <div className="absolute inset-0 overflow-hidden bg-[#f1ede4] dark:bg-[#23221f]" aria-label="Offline map">
            <div className="absolute inset-0 opacity-40 [background-image:linear-gradient(var(--hairline)_1px,transparent_1px),linear-gradient(90deg,var(--hairline)_1px,transparent_1px)] [background-size:44px_44px]" />
            {center && (
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" aria-label="Your location">
                    <span className="block size-[18px] rounded-full border-[3px] border-white bg-user-location shadow" />
                </span>
            )}
            {placed.map(({ m, x, y }) => {
                const style = categoryStyle(m.category);
                const Icon = style.icon;
                return (
                    <button
                        key={m.id}
                        type="button"
                        aria-label={m.label}
                        onClick={() => (m.placeId ? onOpenPlace(m.placeId) : m.onClick?.())}
                        className={cn("absolute -translate-x-1/2 -translate-y-full p-1", m.visited && "opacity-70")}
                        style={{ left: `${x}%`, top: `${y}%` }}
                    >
                        <span className="tm-pin" style={{ background: m.visited ? "#b9b5ab" : style.color }}>
                            <span>
                                <Icon className="size-[18px]" />
                            </span>
                        </span>
                    </button>
                );
            })}
            <div className="absolute left-1/2 top-[45%] -translate-x-1/2 rounded-md bg-surface-raised px-3 py-2 text-sm text-ink shadow-raised md:top-6">
                <WifiOff className="mr-1.5 inline size-4 align-[-3px] text-info" />
                Map needs a connection
            </div>
        </div>
    );
};
