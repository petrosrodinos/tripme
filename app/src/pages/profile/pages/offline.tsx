import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, CloudDownload, HardDrive, Plus, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useDeleteOfflinePack, useOfflinePacks, usePackDownloads, useRefreshOfflinePack, useStartPackDownload } from "@/features/offline-packs/hooks/use-offline-packs";
import { OfflinePackStatuses, type OfflinePackEntry } from "@/features/offline-packs/interfaces/offline-packs.interfaces";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useOnline } from "@/hooks/use-online";
import { PanelHeader } from "../components/panel-header";
import { PackComposer } from "../components/pack-composer";
import { PackRow } from "../components/pack-row";
import { formatBytes } from "../utils/bytes";

/** Settings → Offline areas: download, update and delete city packs; storage used (§3.13). */
export default function OfflinePage() {
    usePageMetadata({ title: "Offline areas" });
    const online = useOnline();
    // "Download for offline" from a list arrives as ?list=<id> and opens the composer on that list.
    const [searchParams] = useSearchParams();
    const initialListId = searchParams.get("list");
    const [composing, setComposing] = useState(!!initialListId);
    // Phones: keep the map visible while choosing the area to download.
    useSheetSnap(composing ? "half" : "page", [composing]);

    const packs = useOfflinePacks();
    const downloads = usePackDownloads();
    const startDownload = useStartPackDownload();
    const refresh = useRefreshOfflinePack();
    const remove = useDeleteOfflinePack();
    const [deleting, setDeleting] = useState<OfflinePackEntry | null>(null);

    const entries = packs.data?.entries ?? [];
    const expiredCount = entries.filter((e) => e.expired && e.local).length;
    const atLimit = !!packs.data?.server_loaded && entries.filter((e) => e.server).length >= packs.data.max_packs;

    // Resume packs still being prepared (e.g. after a reload) so they download when ready.
    const buildingIds = entries.filter((e) => e.server?.status === OfflinePackStatuses.BUILDING).map((e) => e.id);
    useEffect(() => {
        if (!online) return;
        buildingIds.forEach((id) => !downloads.has(id) && startDownload(id));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [buildingIds.join(","), online]);

    return (
        <>
            <PanelHeader
                title="Offline areas"
                subtitle="Places, summaries and your notes for an area, saved on this device."
                actions={
                    !composing && (
                        <Button size="sm" onClick={() => setComposing(true)} disabled={!online || atLimit}>
                            <Plus /> New
                        </Button>
                    )
                }
            />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-8">
                {!online && (
                    <p className="mx-4 mb-3 flex items-center gap-1.5 text-[13px] text-muted-text md:mx-6">
                        <WifiOff className="size-3.5" /> You're offline — downloading and updating need a connection.
                    </p>
                )}
                {atLimit && !composing && (
                    <p className="mx-4 mb-3 text-[13px] text-muted-text md:mx-6">You can keep up to {packs.data?.max_packs} offline packs. Delete one to download another area.</p>
                )}
                {composing && <PackComposer initialListId={initialListId} onDone={() => setComposing(false)} />}

                {expiredCount > 0 && (
                    <div className="mx-4 mb-3 flex items-start gap-2 rounded-md bg-warning/10 px-3.5 py-3 text-sm text-ink md:mx-6" role="status">
                        <AlertTriangle className="mt-0.5 size-4 flex-none text-warning" />
                        <span>
                            {expiredCount} pack{expiredCount === 1 ? " has" : "s have"} expired. Update {expiredCount === 1 ? "it" : "them"} to keep using {expiredCount === 1 ? "it" : "them"} offline.
                        </span>
                    </div>
                )}

                {packs.isPending ? (
                    <PacksSkeleton />
                ) : packs.isError && !entries.length ? (
                    <EmptyState
                        icon={CloudDownload}
                        title="Couldn't load offline areas"
                        description={packs.error.message}
                        action={
                            <Button variant="secondary" onClick={() => void packs.refetch()}>
                                Try again
                            </Button>
                        }
                    />
                ) : !entries.length ? (
                    !composing && (
                        <EmptyState
                            icon={CloudDownload}
                            title="No offline areas yet"
                            description="Download an area before you travel: the nearby list, place summaries and your lists keep working without a connection."
                            action={
                                <Button onClick={() => setComposing(true)} disabled={!online}>
                                    <CloudDownload /> Download for offline
                                </Button>
                            }
                        />
                    )
                ) : (
                    <>
                        <div className="flex items-center gap-2 border-b border-hairline-soft px-4 pb-3 text-[13px] font-medium text-muted-text md:px-6">
                            <HardDrive className="size-4" />
                            <span className="num">
                                {formatBytes(packs.data?.local_bytes ?? 0)} used on this device · {entries.length} of {packs.data?.max_packs} packs
                            </span>
                        </div>
                        {entries.map((entry) => (
                            <PackRow
                                key={entry.id}
                                entry={entry}
                                progress={downloads.get(entry.id)}
                                online={online}
                                updating={refresh.isPending && refresh.variables === entry.id}
                                onUpdate={() => refresh.mutate(entry.id)}
                                onDownload={() => startDownload(entry.id)}
                                onDelete={() => setDeleting(entry)}
                            />
                        ))}
                        <p className="px-4 pt-4 text-[13px] text-muted-text md:px-6">
                            Offline: the nearby list, place sheets with summaries, your lists, notes and saved conversations work. The map background, questions, photo lookup, the day planner and weather need a connection.
                        </p>
                    </>
                )}
            </div>

            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Delete “${deleting?.name ?? ""}”?`}
                description="The places and summaries saved for this area are removed from this device. Your lists, notes and conversations are not affected."
                confirmText="Delete"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => deleting && remove.mutate({ id: deleting.id, onServer: !!deleting.server }, { onSuccess: () => setDeleting(null) })}
            />
        </>
    );
}

const PacksSkeleton = () => (
    <div>
        {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="space-y-2 border-b border-hairline-soft px-4 py-4 md:px-6">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3.5 w-2/3" />
                <Skeleton className="h-3.5 w-1/3" />
            </div>
        ))}
    </div>
);
