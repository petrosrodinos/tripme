import { useRef, useState, type FC } from "react";
import { useSearchParams } from "react-router-dom";
import { Camera, ImageOff, Loader2, SearchX } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PlaceRow, CategoryMeta } from "@/components/places/place-row";
import { useIdentifyPlace } from "@/features/places/hooks/use-places";
import type { IdentifyResult } from "@/features/places/interfaces/places.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { useActiveLocation, useLocationStore } from "@/stores/location";
import { useMapStore } from "@/stores/map";
import { usePhotoLookupStore } from "@/stores/photo-lookup";
import { useSheetStore } from "@/stores/sheet";
import { useOnline } from "@/hooks/use-online";
import { resizeImage } from "@/lib/image";
import { formatDistance } from "@/lib/format";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { PLACE_PARAM } from "@/routes/routes";
import { cn } from "@/lib/utils";

type Phase = "idle" | "preparing" | "matching" | "result";

/** Camera button + "What's this?" flow (§3.11). The photo is resized, EXIF-stripped and never stored. */
export const PhotoLookupButton: FC<{ className?: string; onSearchInstead: () => void }> = ({ className, onSearchInstead }) => {
    const inputRef = useRef<HTMLInputElement>(null);
    const controllerRef = useRef<AbortController | null>(null);
    const [phase, setPhase] = useState<Phase>("idle");
    const [result, setResult] = useState<IdentifyResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const online = useOnline();
    const { language, units } = usePreferences();
    const active = useActiveLocation();
    const position = useLocationStore((s) => s.position);
    const compass = useLocationStore((s) => s.compass);
    const viewport = useMapStore((s) => s.viewport);
    const identify = useIdentifyPlace();
    const setLookup = usePhotoLookupStore((s) => s.setResult);
    const [, setSearchParams] = useSearchParams();
    const photoRef = useRef<Blob | null>(null);

    const openPlace = (id: string) => {
        setLookup(id, photoRef.current);
        const next = new URLSearchParams(window.location.search);
        next.set(PLACE_PARAM, id);
        setSearchParams(next);
        useSheetStore.getState().setSnap("half");
        setPhase("idle");
    };

    const run = async (file: File) => {
        const point = active ?? viewport?.center;
        if (!point) {
            setError("Turn on location or move the map to where you are, then try again.");
            setPhase("result");
            return;
        }
        controllerRef.current = new AbortController();
        setError(null);
        setResult(null);
        setPhase("preparing");
        try {
            const photo = await resizeImage(file);
            photoRef.current = photo;
            setPhase("matching");
            const r = await identify.mutateAsync({
                input: { photo, lat: point.lat, lng: point.lng, heading: position?.heading ?? compass, accuracy: position?.accuracy, lang: language },
                signal: controllerRef.current.signal,
            });
            if (r.result === "match" && r.place) {
                openPlace(r.place.id);
                return;
            }
            setResult(r);
            setPhase("result");
        } catch (e) {
            if (controllerRef.current?.signal.aborted) return;
            setError((e as Error).message);
            setPhase("result");
        }
    };

    const cancel = () => {
        controllerRef.current?.abort();
        setPhase("idle");
    };

    return (
        <>
            <button
                type="button"
                aria-label={online ? "Identify a place from a photo" : "Photo lookup needs a connection"}
                title={online ? "What's this? Take a photo" : "Photo lookup needs a connection"}
                disabled={!online}
                onClick={() => inputRef.current?.click()}
                className={cn("grid size-10 flex-none place-items-center rounded-full text-ink transition-colors hover:bg-surface-card disabled:opacity-40", className)}
            >
                <Camera className="size-5" />
            </button>
            <input
                ref={inputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) void run(file);
                }}
            />
            <Dialog open={phase !== "idle"} onOpenChange={(o) => !o && cancel()}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{phase === "result" ? (result?.result === "possible" ? "Is it one of these?" : "Couldn't identify it") : "What's this?"}</DialogTitle>
                        <DialogDescription>
                            {phase === "preparing" && "Preparing your photo…"}
                            {phase === "matching" && "Comparing it with places around you…"}
                            {phase === "result" && result?.result === "possible" && "We're not sure. Pick the place you photographed."}
                            {phase === "result" && result?.result !== "possible" && (error ?? "We couldn't match your photo to a nearby place.")}
                        </DialogDescription>
                    </DialogHeader>

                    {(phase === "preparing" || phase === "matching") && (
                        <div className="flex flex-col gap-3">
                            {[
                                { key: "preparing", label: "Resizing and removing photo metadata" },
                                { key: "matching", label: "Matching against nearby places" },
                            ].map((step, i) => {
                                const done = phase === "matching" && i === 0;
                                const current = step.key === phase;
                                return (
                                    <div key={step.key} className={cn("flex items-center gap-3 text-[15px]", !done && !current && "text-muted-text")}>
                                        {current ? <Loader2 className="size-4 animate-spin text-primary" /> : <span className={cn("size-2 rounded-full", done ? "bg-success" : "bg-hairline")} />}
                                        {step.label}
                                    </div>
                                );
                            })}
                            <p className="caption text-muted-text">Your photo is processed in memory and not stored.</p>
                            <Button variant="ghost" onClick={cancel} className="self-end">
                                Cancel
                            </Button>
                        </div>
                    )}

                    {phase === "result" && result?.result === "possible" && (
                        <div className="-mx-5 sm:-mx-6">
                            {result.candidates.slice(0, 3).map((p) => (
                                <PlaceRow
                                    key={p.id}
                                    name={p.name}
                                    category={p.category}
                                    thumbnailUrl={p.thumbnail_url}
                                    meta={[<><CategoryMeta category={p.category} label={getPlaceCategoryLabel(p.category)} /> · {formatDistance(p.distance_m, units)}</>]}
                                    onOpen={() => openPlace(p.id)}
                                />
                            ))}
                        </div>
                    )}

                    {phase === "result" && result?.result !== "possible" && (
                        <div className="flex flex-col gap-4">
                            <div className="flex items-start gap-3 rounded-lg bg-surface-card p-3.5 text-[15px] text-body">
                                {error ? <ImageOff className="mt-0.5 size-5 flex-none text-muted-text" /> : <SearchX className="mt-0.5 size-5 flex-none text-muted-text" />}
                                <ul className="list-disc space-y-1 pl-4">
                                    <li>Move closer and fit the whole building in the frame.</li>
                                    <li>Face the place you're photographing so the compass helps.</li>
                                    <li>Make sure your location is accurate.</li>
                                </ul>
                            </div>
                            <div className="flex gap-2">
                                <Button variant="ghost" className="flex-1" onClick={() => inputRef.current?.click()}>
                                    Try again
                                </Button>
                                <Button
                                    className="flex-1"
                                    onClick={() => {
                                        setPhase("idle");
                                        onSearchInstead();
                                    }}
                                >
                                    Search instead
                                </Button>
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
};
