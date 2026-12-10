import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { BookOpen, FileDown, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useJournalRecap } from "@/features/journal/hooks/use-journal";
import type { RecapQuery } from "@/features/journal/interfaces/journal.interfaces";
import { useLists } from "@/features/lists/hooks/use-lists";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import type { MapMarker } from "@/stores/map";
import { SavedHeader } from "@/pages/saved/components/saved-header";
import { DateRangeFilter } from "@/pages/saved/components/date-range-filter";
import { RecapDocument } from "@/pages/saved/components/recap-document";
import { OfflineHint } from "@/pages/saved/components/offline-hint";
import { useListMapView } from "@/pages/saved/hooks/use-list-map-view";
import { useMapMarkers } from "@/pages/saved/hooks/use-map-markers";
import { RecapParams, recapPath } from "@/pages/saved/utils/recap-params";

const LAYER = "saved-recap";
const BY_DATE = "dates";

/**
 * Printable trip recap for a date range or a list (§3.12). "Save as PDF" prints a separate copy
 * mounted in <body> while the app root is hidden from print.
 */
export default function RecapPage() {
    usePageMetadata({ title: "Trip recap" });
    const [view, setView] = useListMapView();
    const online = useOnline();
    const [searchParams, setSearchParams] = useSearchParams();
    const lists = useLists();

    const listId = searchParams.get(RecapParams.LIST);
    const from = searchParams.get(RecapParams.FROM) ?? "";
    const to = searchParams.get(RecapParams.TO) ?? "";
    const query = useMemo<RecapQuery>(() => (listId ? { list_id: listId } : { ...(from ? { from } : {}), ...(to ? { to } : {}) }), [listId, from, to]);
    const recap = useJournalRecap(query);

    const update = (params: { from?: string; to?: string; list?: string | null }) => {
        const target = new URL(recapPath({ from: params.from, to: params.to, list: params.list }), window.location.origin);
        setSearchParams(target.searchParams, { replace: true });
    };

    // Print: hide the app shell and print the standalone copy, always in light colours.
    useEffect(() => {
        const root = document.getElementById("root");
        root?.classList.add("print:hidden");
        let wasDark = false;
        const before = () => {
            wasDark = document.documentElement.classList.contains("dark");
            document.documentElement.classList.remove("dark");
        };
        const after = () => {
            if (wasDark) document.documentElement.classList.add("dark");
        };
        window.addEventListener("beforeprint", before);
        window.addEventListener("afterprint", after);
        return () => {
            root?.classList.remove("print:hidden");
            window.removeEventListener("beforeprint", before);
            window.removeEventListener("afterprint", after);
        };
    }, []);

    const markers = useMemo<MapMarker[]>(
        () =>
            (recap.data?.places ?? []).map((p) => ({
                id: p.place_id,
                placeId: p.place_id,
                lat: p.lat,
                lng: p.lng,
                category: p.category,
                label: p.name,
                variant: "numbered",
                number: p.index,
                visited: !!p.visited_at,
            })),
        [recap.data],
    );
    useMapMarkers(LAYER, markers, recap.data ? JSON.stringify(query) : null);

    const source = listId ?? BY_DATE;
    const printable = !!recap.data?.places.length;

    let body;
    if (recap.isPending) {
        body = <RecapSkeleton />;
    } else if (recap.isError && !recap.data) {
        body = (
            <EmptyState
                icon={BookOpen}
                title={online ? "Couldn't build the recap" : "The recap needs a connection"}
                description={online ? recap.error.message : "Recaps you've opened before stay available offline. Reconnect to build this one."}
                action={
                    online && (
                        <Button variant="secondary" onClick={() => void recap.refetch()}>
                            <RotateCw /> Retry
                        </Button>
                    )
                }
            />
        );
    } else if (!recap.data.places.length) {
        body = (
            <EmptyState
                icon={BookOpen}
                title={listId ? "This list has no places yet" : "No visited places in these dates"}
                description={listId ? "Add places to the list, then build its recap." : "Pick other dates, or mark places as visited first."}
            />
        );
    } else {
        body = (
            <div className="px-4 pb-6 pt-2 md:px-6">
                <RecapDocument recap={recap.data} />
            </div>
        );
    }

    return (
        <>
            <SavedHeader title="Trip recap" back={{ to: Routes.saved.journal, label: "Back to journal" }} view={view} onView={setView} className="no-print">
                <div className="mt-3 flex flex-col gap-3">
                    <Select value={source} onValueChange={(v) => update(v === BY_DATE ? { from, to } : { list: v })}>
                        <SelectTrigger aria-label="Recap source" className="h-11">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value={BY_DATE}>Visited places by date</SelectItem>
                            {!!lists.data?.length && <SelectSeparator />}
                            {lists.data?.map((l) => (
                                <SelectItem key={l.id} value={l.id}>
                                    {l.emoji && !l.is_default ? `${l.emoji} ` : ""}
                                    {l.name}
                                </SelectItem>
                            ))}
                            {listId && !lists.data?.some((l) => l.id === listId) && <SelectItem value={listId}>{recap.data?.title ?? "List"}</SelectItem>}
                        </SelectContent>
                    </Select>
                    {!listId && <DateRangeFilter from={from} to={to} onChange={(r) => update(r)} />}
                    <Button onClick={() => window.print()} disabled={!printable} className="w-full">
                        <FileDown /> Save as PDF
                    </Button>
                    {printable && <p className="caption -mt-1 text-center text-muted-text">Choose “Save as PDF” as the printer.</p>}
                    {!online && recap.data && <OfflineHint>You're offline — showing a recap saved on this device.</OfflineHint>}
                </div>
            </SavedHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>
            {recap.data &&
                printable &&
                createPortal(
                    <div className="hidden print:block">
                        <RecapDocument recap={recap.data} print />
                    </div>,
                    document.body,
                )}
        </>
    );
}

const RecapSkeleton = () => (
    <div aria-hidden className="px-4 pt-2 md:px-6">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-3 h-8 w-2/3" />
        <Skeleton className="mt-2 h-3 w-1/2" />
        <Skeleton className="mt-4 aspect-[16/9] w-full rounded-lg" />
        {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex gap-3 border-b border-hairline-soft py-3.5">
                <Skeleton className="size-7 rounded-full" />
                <div className="flex-1">
                    <Skeleton className="h-5 w-1/2" />
                    <Skeleton className="mt-2 h-3 w-1/3" />
                </div>
                <Skeleton className="size-20 rounded-[10px]" />
            </div>
        ))}
    </div>
);
