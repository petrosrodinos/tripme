import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { BookOpen, CalendarX, MapPin, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { SavedSections } from "@/config/constants/dropdowns/lists/saved-view.options";
import { useJournal, useVisitedMap } from "@/features/journal/hooks/use-journal";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { openPlaceSheet } from "@/lib/open-place";
import { useMapStore, type MapMarker } from "@/stores/map";
import { SavedHeader } from "@/pages/saved/components/saved-header";
import { SavedTabs } from "@/pages/saved/components/saved-tabs";
import { JournalStats } from "@/pages/saved/components/journal-stats";
import { DateRangeFilter } from "@/pages/saved/components/date-range-filter";
import { JournalExportMenu } from "@/pages/saved/components/journal-export-menu";
import { JournalEntryRow } from "@/pages/saved/components/journal-entry-row";
import { OfflineHint } from "@/pages/saved/components/offline-hint";
import { useListMapView } from "@/pages/saved/hooks/use-list-map-view";
import { useMapMarkers } from "@/pages/saved/hooks/use-map-markers";
import { groupJournal } from "@/pages/saved/utils/journal.utils";
import { RecapParams, recapPath } from "@/pages/saved/utils/recap-params";

const LAYER = "saved-journal";

/** Saved → Journal (§3.12): stats, visited map, and a timeline by day and city with notes and photos. */
export default function JournalPage() {
    usePageMetadata({ title: "Journal" });
    const [view, setView] = useListMapView();
    const navigate = useNavigate();
    const online = useOnline();
    const [searchParams, setSearchParams] = useSearchParams();
    const hoveredId = useMapStore((s) => s.hoveredId);
    const setHovered = useMapStore((s) => s.setHovered);

    // The range lives in the URL so it survives opening a place over the journal.
    const from = searchParams.get(RecapParams.FROM) ?? "";
    const to = searchParams.get(RecapParams.TO) ?? "";
    const setRange = (range: { from: string; to: string }) => {
        const next = new URLSearchParams(searchParams);
        for (const [key, value] of [
            [RecapParams.FROM, range.from],
            [RecapParams.TO, range.to],
        ] as const) {
            if (value) next.set(key, value);
            else next.delete(key);
        }
        setSearchParams(next, { replace: true });
    };

    const query = useMemo(() => ({ ...(from ? { from } : {}), ...(to ? { to } : {}) }), [from, to]);
    const journal = useJournal(query);
    const visitedMap = useVisitedMap();

    const entries = useMemo(() => journal.data?.pages.flatMap((p) => p.data) ?? [], [journal.data]);
    const groups = useMemo(() => groupJournal(entries), [entries]);
    const firstPage = journal.data?.pages[0];
    const stats = firstPage?.meta.stats ?? null;
    const total = firstPage?.meta.total ?? 0;
    const ranged = !!(from || to);

    // Visited map: every visited place (muted marker + check), limited to the chosen dates.
    const markers = useMemo<MapMarker[]>(
        () =>
            (visitedMap.data ?? [])
                .filter((p) => {
                    if (!ranged) return true;
                    const day = p.visited_at?.slice(0, 10);
                    return !!day && (!from || day >= from) && (!to || day <= to);
                })
                .map((p) => ({ id: p.place_id, placeId: p.place_id, lat: p.lat, lng: p.lng, category: p.category, label: p.name, visited: true, cluster: true })),
        [visitedMap.data, ranged, from, to],
    );
    useMapMarkers(LAYER, markers, visitedMap.data ? `${from}|${to}` : null);

    let body;
    if (journal.isPending) {
        body = <TimelineSkeleton />;
    } else if (journal.isError && !journal.data) {
        body = (
            <EmptyState
                icon={BookOpen}
                title="Couldn't load your journal"
                description={online ? journal.error.message : "You're offline and the journal hasn't been opened on this device yet."}
                action={
                    online && (
                        <Button variant="secondary" onClick={() => void journal.refetch()}>
                            <RotateCw /> Retry
                        </Button>
                    )
                }
            />
        );
    } else if (!entries.length) {
        body = ranged ? (
            <EmptyState
                icon={CalendarX}
                title="Nothing visited in these dates"
                description="Try other dates, or clear them to see your whole journal."
                action={
                    <Button variant="secondary" onClick={() => setRange({ from: "", to: "" })}>
                        Clear dates
                    </Button>
                }
            />
        ) : (
            <EmptyState icon={MapPin} title="No visited places yet" description="Mark a place as visited from its page or from any list. It shows up here with your notes and photos." />
        );
    } else {
        body = (
            <>
                <ol aria-label="Journal timeline">
                    {groups.map((g) => (
                        <li key={g.day}>
                            <h2 className="sticky top-0 z-[1] border-b border-hairline-soft bg-canvas/95 px-4 py-2 backdrop-blur-sm md:px-6">
                                <span className="title-sm">{g.label}</span>
                                <span className="caption ml-2 text-muted-text tabular-nums">
                                    {g.cities.reduce((n, c) => n + c.entries.length, 0)} place{g.cities.reduce((n, c) => n + c.entries.length, 0) === 1 ? "" : "s"}
                                </span>
                            </h2>
                            {g.cities.map((c) => (
                                <section key={`${g.day}-${c.key}`} aria-label={c.label ?? "Location unknown"}>
                                    {c.label && (
                                        <div className="caption flex items-center gap-1 px-4 pb-0.5 pt-2.5 text-muted-text md:px-6">
                                            <MapPin className="size-3.5" /> {c.label}
                                        </div>
                                    )}
                                    {c.entries.map((e) => (
                                        <JournalEntryRow
                                            key={e.place_id}
                                            entry={e}
                                            hovered={hoveredId === e.place_id}
                                            onOpen={() => openPlaceSheet(setSearchParams, e.place_id)}
                                            onHover={(h) => setHovered(h ? e.place_id : null)}
                                        />
                                    ))}
                                </section>
                            ))}
                        </li>
                    ))}
                </ol>
                {journal.hasNextPage && (
                    <div className="flex justify-center px-4 py-4">
                        <Button variant="secondary" onClick={() => void journal.fetchNextPage()} loading={journal.isFetchingNextPage} disabled={!online}>
                            Show more · {total - entries.length} left
                        </Button>
                    </div>
                )}
                <p className="caption px-4 py-4 text-muted-text md:px-6">Your notes and photos are private. Place data © Google · Wikipedia (CC BY-SA)</p>
            </>
        );
    }

    return (
        <>
            <SavedHeader title="Saved" view={view} onView={setView}>
                <SavedTabs value={SavedSections.JOURNAL} />
            </SavedHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="px-4 pb-3 md:px-6">
                    <JournalStats stats={stats} />
                    <div className="mt-4">
                        <DateRangeFilter from={from} to={to} onChange={setRange} />
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="caption text-muted-text tabular-nums" aria-live="polite">
                            {journal.data ? (ranged ? `${total} visited in these dates` : `${total} visited`) : ""}
                        </span>
                        <div className="flex gap-2">
                            <Button variant="secondary" size="sm" onClick={() => navigate(recapPath({ from, to }))} disabled={!total}>
                                <BookOpen /> Trip recap
                            </Button>
                            <JournalExportMenu online={online} disabled={!stats?.places} />
                        </div>
                    </div>
                    {!online && <OfflineHint className="mt-2">You're offline — showing your saved journal. Exports and photos need a connection.</OfflineHint>}
                </div>
                {body}
            </div>
        </>
    );
}

const TimelineSkeleton = () => (
    <div aria-hidden>
        <div className="border-b border-hairline-soft px-4 py-2 md:px-6">
            <Skeleton className="h-5 w-32" />
        </div>
        {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex min-h-[88px] items-start gap-3 border-b border-hairline-soft px-4 py-3 md:px-6">
                <Skeleton className="size-16 rounded-[10px]" />
                <div className="flex-1">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="mt-2 h-3 w-1/3" />
                    <Skeleton className="mt-2 h-3 w-5/6" />
                </div>
            </div>
        ))}
    </div>
);
