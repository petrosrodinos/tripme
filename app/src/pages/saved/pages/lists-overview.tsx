import { useMemo, useState, type FC } from "react";
import { useNavigate } from "react-router-dom";
import { Bookmark, ChevronRight, MoreHorizontal, Pencil, Plus, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { SavedSections } from "@/config/constants/dropdowns/lists/saved-view.options";
import { useDeleteList, useLists, useReorderLists, useSavedPlaces } from "@/features/lists/hooks/use-lists";
import type { PlaceList } from "@/features/lists/interfaces/lists.interfaces";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import type { MapMarker } from "@/stores/map";
import { cn } from "@/lib/utils";
import { SavedHeader } from "@/pages/saved/components/saved-header";
import { SavedTabs } from "@/pages/saved/components/saved-tabs";
import { ListMosaic } from "@/pages/saved/components/list-mosaic";
import { ListFormDialog } from "@/pages/saved/components/list-form-dialog";
import { RecentQuestions } from "@/pages/saved/components/recent-questions";
import { OfflineHint } from "@/pages/saved/components/offline-hint";
import { DragHandle, SortableItem, SortableList, type HandleProps } from "@/pages/saved/components/sortable";
import { useListMapView } from "@/pages/saved/hooks/use-list-map-view";
import { useMapMarkers } from "@/pages/saved/hooks/use-map-markers";

const LAYER = "saved-lists";

/** Saved → Lists: Favorites pinned first, other lists in the user's order (§3.6). */
export default function ListsOverviewPage() {
    usePageMetadata({ title: "Saved" });
    const [view, setView] = useListMapView();
    const navigate = useNavigate();
    const online = useOnline();
    const lists = useLists();
    const saved = useSavedPlaces();
    const reorder = useReorderLists();
    const remove = useDeleteList();
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<PlaceList | null>(null);
    const [deleting, setDeleting] = useState<PlaceList | null>(null);

    // Every saved place on the map: heart for Favorites, bookmark for other lists (§5.3).
    const markers = useMemo<MapMarker[]>(
        () =>
            (saved.data ?? []).map((p) => ({
                id: p.place_id,
                placeId: p.place_id,
                lat: p.lat,
                lng: p.lng,
                category: p.category,
                label: p.name,
                favorite: p.is_favorite,
                saved: !p.is_favorite,
                cluster: true,
            })),
        [saved.data],
    );
    useMapMarkers(LAYER, markers, saved.data ? LAYER : null);

    const all = lists.data ?? [];
    const favorites = all.find((l) => l.is_default);
    const others = all.filter((l) => !l.is_default);

    const openForm = (list: PlaceList | null) => {
        setEditing(list);
        setFormOpen(true);
    };

    return (
        <>
            <SavedHeader title="Saved" view={view} onView={setView}>
                <SavedTabs value={SavedSections.LISTS} />
            </SavedHeader>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-2 md:px-6">
                    <Overline>
                        <Bookmark /> Your lists
                    </Overline>
                    <Button
                        variant="soft"
                        size="sm"
                        onClick={() => openForm(null)}
                        disabled={!online || !lists.data}
                        title={online ? undefined : "Creating a list needs a connection"}
                    >
                        <Plus /> New list
                    </Button>
                </div>
                {!online && <OfflineHint className="px-4 pb-2 md:px-6">You're offline — showing saved lists. Creating, renaming and reordering need a connection.</OfflineHint>}

                {lists.isPending && <ListsSkeleton />}

                {lists.isError && !lists.data && (
                    <EmptyState
                        icon={Bookmark}
                        title="Couldn't load your lists"
                        description={lists.error.message}
                        action={
                            <Button variant="secondary" onClick={() => void lists.refetch()}>
                                <RotateCw /> Retry
                            </Button>
                        }
                    />
                )}

                {favorites && <ListRow list={favorites} onOpen={() => navigate(Routes.saved.list(favorites.id))} />}

                {others.length > 0 && (
                    <SortableList ids={others.map((l) => l.id)} onReorder={(ids) => reorder.mutate(ids)}>
                        {others.map((list) => (
                            <SortableItem key={list.id} id={list.id} disabled={!online || others.length < 2}>
                                {(handle) => (
                                    <ListRow
                                        list={list}
                                        handle={handle}
                                        online={online}
                                        onOpen={() => navigate(Routes.saved.list(list.id))}
                                        onRename={() => openForm(list)}
                                        onDelete={() => setDeleting(list)}
                                    />
                                )}
                            </SortableItem>
                        ))}
                    </SortableList>
                )}

                {lists.data && !others.length && (
                    <p className="caption px-4 py-4 text-muted-text md:px-6">Make lists for trips, cities or themes — a place can be in several lists.</p>
                )}

                <RecentQuestions />
            </div>

            <ListFormDialog open={formOpen} onOpenChange={setFormOpen} list={editing} onCreated={(l) => navigate(Routes.saved.list(l.id))} />

            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title={`Delete “${deleting?.name ?? ""}”?`}
                description="Only the list is removed. Its places stay in your other lists, and your notes and visited marks are kept."
                confirmText="Delete list"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
            />
        </>
    );
}

interface ListRowProps {
    list: PlaceList;
    handle?: HandleProps | null;
    online?: boolean;
    onOpen: () => void;
    onRename?: () => void;
    onDelete?: () => void;
}

/** List card: mosaic, name and count. Favorites has no rename / delete / drag (§3.6). */
const ListRow: FC<ListRowProps> = ({ list, handle, online, onOpen, onRename, onDelete }) => (
    <div className="flex items-center border-b border-hairline-soft pr-2 hover:bg-surface-soft md:pr-4">
        <div className={cn("flex w-4 flex-none justify-end md:w-6", handle && "w-auto md:w-auto")}>{handle && <DragHandle handle={handle} label={`Reorder ${list.name}`} className="ml-1" />}</div>
        <button type="button" onClick={onOpen} className="flex min-h-[88px] min-w-0 flex-1 items-center gap-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary">
            <ListMosaic list={list} />
            <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                    {!list.is_default && list.emoji && <span aria-hidden>{list.emoji}</span>}
                    <span className="title-sm truncate">{list.name}</span>
                </span>
                <span className="caption mt-0.5 block text-muted-text tabular-nums">
                    {list.item_count} place{list.item_count === 1 ? "" : "s"}
                    {list.is_default && " · Pinned"}
                </span>
            </span>
            {list.is_default && <ChevronRight className="mr-2 size-5 flex-none text-muted-text" />}
        </button>
        {!list.is_default && (
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={`More actions for ${list.name}`}>
                        <MoreHorizontal />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={onRename} disabled={!online}>
                        <Pencil className="size-4" /> Rename
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={onDelete} disabled={!online} className="text-error focus:text-error">
                        <Trash2 className="size-4" /> Delete list
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        )}
    </div>
);

const ListsSkeleton: FC = () => (
    <div aria-hidden>
        {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex min-h-[88px] items-center gap-3 border-b border-hairline-soft px-4 md:px-6">
                <Skeleton className="size-16 rounded-[10px]" />
                <div className="flex-1">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="mt-2 h-3 w-1/4" />
                </div>
            </div>
        ))}
    </div>
);
