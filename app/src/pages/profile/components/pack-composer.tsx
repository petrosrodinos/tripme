import { useEffect, useMemo, useState, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CloudDownload, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCreateOfflinePack, useOfflinePackPreview } from "@/features/offline-packs/hooks/use-offline-packs";
import {
    PACK_MAX_SIDE_KM,
    PACK_RADIUS_OPTIONS,
    PackAreaModes,
    OfflinePackSources,
    type PackAreaMode,
    type PackSourceInput,
} from "@/features/offline-packs/interfaces/offline-packs.interfaces";
import { useLists } from "@/features/lists/hooks/use-lists";
import { usePreferences } from "@/features/users/hooks/use-users";
import { getPackAreaModeDescription, PackAreaModeFormOptions } from "@/config/constants/dropdowns/offline/pack-area-mode-form.options";
import { useActiveLocation } from "@/stores/location";
import { useMapStore } from "@/stores/map";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatDate, formatRadius } from "@/lib/format";
import { bboxAround, bboxOfViewport, bboxSizeKm } from "../utils/pack-area";
import { formatBytes } from "../utils/bytes";
import { offlinePackSchema, type OfflinePackFormValues } from "../validation-schemas/profile.schema";

const LAYER = "offline-pack";

interface PackComposerProps {
    onDone: () => void;
    initialListId?: string | null;
}

/** "Download for offline": pick an area, preview place count and size, then download (§3.13). */
export const PackComposer: FC<PackComposerProps> = ({ onDone, initialListId = null }) => {
    const prefs = usePreferences();
    const create = useCreateOfflinePack();
    const lists = useLists();
    const viewport = useMapStore((s) => s.viewport);
    const active = useActiveLocation();
    const [mode, setMode] = useState<PackAreaMode>(initialListId ? PackAreaModes.LIST : PackAreaModes.VIEW);
    const [radius, setRadius] = useState<number>(2000);
    const [listId, setListId] = useState<string | null>(initialListId);

    const form = useForm<OfflinePackFormValues>({
        resolver: zodResolver(offlinePackSchema),
        defaultValues: { name: "", include_food: prefs.default_categories.includes("FOOD") },
    });
    const includeFood = form.watch("include_food");

    const center = active ?? viewport?.center ?? null;
    const selectedList = lists.data?.find((l) => l.id === listId) ?? null;

    // Suggested name follows the chosen source until the user types their own.
    useEffect(() => {
        if (form.getFieldState("name").isDirty) return;
        const today = formatDate(new Date(), { day: "numeric", month: "short" });
        const suggestion =
            mode === PackAreaModes.LIST ? (selectedList?.name ?? "") : mode === PackAreaModes.RADIUS && active?.label ? `${active.label} · ${formatRadius(radius, prefs.units)}` : `${mode === PackAreaModes.RADIUS ? "Around me" : "Map area"} · ${today}`;
        form.setValue("name", suggestion.slice(0, 80));
    }, [mode, selectedList?.name, radius, active?.label, prefs.units, form]);

    const viewBox = bboxOfViewport(viewport);
    const viewSize = viewBox ? bboxSizeKm(viewBox) : null;
    const viewTooLarge = !!viewSize && (viewSize.width > PACK_MAX_SIDE_KM || viewSize.height > PACK_MAX_SIDE_KM);

    // Rounded (≈ 100 m) so GPS jitter doesn't re-run the preview.
    const cLat = center ? Math.round(center.lat * 1000) / 1000 : null;
    const cLng = center ? Math.round(center.lng * 1000) / 1000 : null;
    const viewKey = viewBox && !viewTooLarge ? `${viewBox.min_lat},${viewBox.min_lng},${viewBox.max_lat},${viewBox.max_lng}` : null;

    const input = useMemo<PackSourceInput | null>(() => {
        const base = { include_food: includeFood, lang: prefs.language };
        if (mode === PackAreaModes.LIST) return listId ? { ...base, source: OfflinePackSources.LIST, source_id: listId } : null;
        if (mode === PackAreaModes.RADIUS) return cLat != null && cLng != null ? { ...base, source: OfflinePackSources.AREA, bbox: bboxAround({ lat: cLat, lng: cLng }, radius) } : null;
        if (!viewKey) return null;
        const [min_lat, min_lng, max_lat, max_lng] = viewKey.split(",").map(Number);
        return { ...base, source: OfflinePackSources.AREA, bbox: { min_lat, min_lng, max_lat, max_lng } };
    }, [mode, listId, cLat, cLng, radius, viewKey, includeFood, prefs.language]);

    const debouncedInput = useDebouncedValue(input, 600);
    const preview = useOfflinePackPreview(debouncedInput);
    const previewCurrent = debouncedInput === input;

    // Show the circle being downloaded on the shared map.
    const setLayer = useMapStore((s) => s.setLayer);
    const clearLayer = useMapStore((s) => s.clearLayer);
    useEffect(() => {
        if (mode !== PackAreaModes.RADIUS || cLat == null || cLng == null) {
            clearLayer(LAYER);
            return;
        }
        const c = { lat: cLat, lng: cLng };
        setLayer(LAYER, { circles: [{ id: "pack-area", center: c, radius }] });
        const b = bboxAround(c, radius);
        useMapStore.getState().fitTo([
            { lat: b.max_lat, lng: b.max_lng },
            { lat: b.min_lat, lng: b.min_lng },
        ]);
    }, [mode, radius, cLat, cLng, setLayer, clearLayer]);
    useEffect(() => () => clearLayer(LAYER), [clearLayer]);

    const submit = (values: OfflinePackFormValues) => {
        if (!input) return;
        create.mutate({ ...input, name: values.name.trim(), include_food: values.include_food }, { onSuccess: onDone });
    };

    const canDownload = !!input && previewCurrent && preview.isSuccess && preview.data.place_count > 0;

    return (
        <section aria-label="Download for offline" className="mx-4 mb-4 rounded-lg border border-hairline bg-surface-soft p-4 md:mx-6">
            <div className="title-sm flex items-center gap-2">
                <CloudDownload className="size-[18px] text-primary" /> Download for offline
            </div>
            <Segmented<PackAreaMode>
                label="What to download"
                className="mt-3"
                value={mode}
                onChange={setMode}
                options={PackAreaModeFormOptions.map((o) => ({ value: o.id, label: o.label }))}
            />
            <p className="mt-2 text-[13px] text-muted-text">{getPackAreaModeDescription(mode)}</p>

            {mode === PackAreaModes.RADIUS && (
                <div className="mt-3">
                    {center ? (
                        <Segmented<number>
                            size="sm"
                            label="Radius"
                            value={radius}
                            onChange={setRadius}
                            options={PACK_RADIUS_OPTIONS.map((r) => ({ value: r, label: formatRadius(r, prefs.units) }))}
                        />
                    ) : (
                        <p className="flex items-center gap-1.5 text-sm text-muted-text">
                            <MapPin className="size-4" /> Turn on location or move the map to choose a centre.
                        </p>
                    )}
                    {center && <p className="mt-2 text-[13px] text-muted-text">{active ? (active.source === "gps" ? "Centred on your location." : `Centred on ${active.label ?? "your chosen point"}.`) : "Centred on the map."}</p>}
                </div>
            )}

            {mode === PackAreaModes.LIST && (
                <div className="mt-3">
                    {lists.isPending ? (
                        <Skeleton className="h-11 w-full" />
                    ) : (
                        <Select value={listId ?? undefined} onValueChange={setListId}>
                            <SelectTrigger aria-label="List to download" className="h-11 rounded-md border-hairline bg-canvas text-base">
                                <SelectValue placeholder="Choose a list" />
                            </SelectTrigger>
                            <SelectContent>
                                {(lists.data ?? []).map((l) => (
                                    <SelectItem key={l.id} value={l.id}>
                                        {l.emoji ? `${l.emoji} ` : ""}
                                        {l.name} · {l.item_count}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    )}
                </div>
            )}

            {mode === PackAreaModes.VIEW && viewTooLarge && (
                <p className="mt-3 flex items-start gap-1.5 text-sm text-warning">
                    <AlertTriangle className="mt-0.5 size-4 flex-none" /> Zoom in — an offline area can be up to {PACK_MAX_SIDE_KM} × {PACK_MAX_SIDE_KM} km (now {Math.round(viewSize!.width)} × {Math.round(viewSize!.height)} km).
                </p>
            )}
            {mode === PackAreaModes.VIEW && !viewBox && <p className="mt-3 text-sm text-muted-text">The map hasn't loaded yet — open Explore and move to the area you want.</p>}

            <div className="mt-4 rounded-md bg-canvas px-3.5 py-3" aria-live="polite">
                {!input ? (
                    <span className="text-sm text-muted-text">Choose an area to see how many places it has.</span>
                ) : preview.isError && previewCurrent ? (
                    <span className="text-sm text-error">{preview.error.message}</span>
                ) : preview.isSuccess && previewCurrent ? (
                    <div>
                        <div className="title-sm num">
                            {preview.data.place_count} place{preview.data.place_count === 1 ? "" : "s"} · ≈ {formatBytes(preview.data.estimated_bytes)}
                        </div>
                        <div className="text-[13px] text-muted-text">
                            {preview.data.place_count === 0
                                ? "No places found here yet — try a larger area or include food & drink."
                                : preview.data.place_count >= preview.data.max_places
                                  ? `The top ${preview.data.max_places} places by notability, with short summaries.`
                                  : "With short AI summaries, key facts and your own notes."}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2">
                        <Skeleton className="h-5 w-40" />
                        <Skeleton className="h-3.5 w-56" />
                    </div>
                )}
            </div>

            <Form {...form}>
                <form onSubmit={form.handleSubmit(submit)} className="mt-4 flex flex-col gap-3" noValidate>
                    <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Name</FormLabel>
                                <FormControl>
                                    <Input maxLength={80} placeholder="e.g. Heraklion old town" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="include_food"
                        render={({ field }) => (
                            <FormItem className="flex items-center justify-between gap-3 space-y-0">
                                <FormLabel className="font-normal">Include food & drink</FormLabel>
                                <FormControl>
                                    <Switch checked={field.value} onCheckedChange={field.onChange} />
                                </FormControl>
                            </FormItem>
                        )}
                    />
                    <div className="mt-1 flex justify-end gap-2">
                        <Button type="button" variant="ghost" onClick={onDone} disabled={create.isPending}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={!canDownload} loading={create.isPending}>
                            <CloudDownload /> Download
                        </Button>
                    </div>
                </form>
            </Form>
        </section>
    );
};
