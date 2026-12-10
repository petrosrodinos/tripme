import { Fragment, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowDownUp, BookOpen, Bookmark, CalendarClock, CloudDownload, Heart, MoreHorizontal, Pencil, RotateCw, SearchX, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastAction } from "@/components/ui/toast";
import { getListItemSortLabel, ListItemSortFormOptions } from "@/config/constants/dropdowns/lists/list-item-sort-form.options";
import { PlaceCategoryFormOptions } from "@/config/constants/dropdowns/places/place-category-form.options";
import { apiErrorStatus } from "@/config/api/axios";
import { useUpdateUserPlace } from "@/features/journal/hooks/use-journal";
import { useToggleFavorite } from "@/features/lists/hooks/use-favorite";
import { useAddListItem, useAllListItems, useDeleteList, useLists, useRemoveListItem, useReorderListItems, useSavedPlaces } from "@/features/lists/hooks/use-lists";
import { DEFAULT_LIST_ALIAS, ListItemSorts, type ListItemSort, type PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { openPlaceSheet } from "@/lib/open-place";
import { Routes } from "@/routes/routes";
import { useActiveLocation } from "@/stores/location";
import { useMapStore, type MapMarker } from "@/stores/map";
import { SavedHeader } from "@/pages/saved/components/saved-header";
import { SearchField } from "@/pages/saved/components/search-field";
import { CategoryFilter } from "@/pages/saved/components/category-filter";
import { ListItemRow } from "@/pages/saved/components/list-item-row";
import { ListFormDialog } from "@/pages/saved/components/list-form-dialog";
import { OfflineHint } from "@/pages/saved/components/offline-hint";
import { SortableItem, SortableList, type HandleProps } from "@/pages/saved/components/sortable";
import { useListMapView } from "@/pages/saved/hooks/use-list-map-view";
import { useMapMarkers } from "@/pages/saved/hooks/use-map-markers";
import { filterListItems, type ListItemView } from "@/pages/saved/utils/list-items.utils";
import { recapPath } from "@/pages/saved/utils/recap-params";

const LAYER = "saved-list";

/** List detail (§3.6): search, category filter, sort incl. custom drag order, note + visited per row, map of its places. */
export default function ListDetailPage() {
    const { id = "" } = useParams();
    const [view, setView] = useListMapView();
    const navigate = useNavigate();
    const [, setSearchParams] = useSearchParams();
    const online = useOnline();
    const { units } = usePreferences();
    const location = useActiveLocation();
    const lists = useLists();
    const items = useAllListItems(id);
    const saved = useSavedPlaces();
    const hoveredId = useMapStore((s) => s.hoveredId);
    const setHovered = useMapStore((s) => s.setHovered);

    const toggleFavorite = useToggleFavorite();
    const add = useAddListItem({ silent: true });
    const remove = useRemoveListItem({ silent: true });
    const updatePlace = useUpdateUserPlace();
    const reorder = useReorderListItems();
    const deleteList = useDeleteList();

    const [q, setQ] = useState("");
    const [category, setCategory] = useState<PlaceCategory | null>(null);
    const [sort, setSort] = useState<ListItemSort>(ListItemSorts.ADDED);
    const [renaming, setRenaming] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const summary = lists.data?.find((l) => (id === DEFAULT_LIST_ALIAS ? l.is_default : l.id === id));
    const list = summary ?? items.data?.list ?? null;
    const isFavorites = !!list?.is_default;
    usePageMetadata({ title: list?.name ?? "List" });

    const all = useMemo(() => items.data?.data ?? [], [items.data]);
    const from = location ? { lat: location.lat, lng: location.lng } : null;
    const effectiveSort = sort === ListItemSorts.DISTANCE && !from ? ListItemSorts.ADDED : sort;
    const categories = useMemo(() => PlaceCategoryFormOptions.map((o) => o.id).filter((c) => all.some((i) => i.category === c)), [all]);
    // A filter whose last place was removed no longer applies.
    const activeCategory = category && categories.includes(category) ? category : null;
    const visible = useMemo(
        () => filterListItems(all, { q, category: activeCategory, sort: effectiveSort, from }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [all, q, activeCategory, effectiveSort, from?.lat, from?.lng],
    );
    const visitedCount = all.filter((i) => i.visited).length;
    const filtered = !!q.trim() || !!activeCategory;
    const canDrag = effectiveSort === ListItemSorts.CUSTOM && !filtered && online && visible.length > 1;

    const savedById = useMemo(() => new Map((saved.data ?? []).map((s) => [s.place_id, s])), [saved.data]);
    const markers = useMemo<MapMarker[]>(
        () =>
            visible.map((i) => {
                const favorite = isFavorites || !!savedById.get(i.place_id)?.is_favorite;
                return { id: i.place_id, placeId: i.place_id, lat: i.lat, lng: i.lng, category: i.category, label: i.name, favorite, saved: !favorite, visited: i.visited, cluster: true };
            }),
        [visible, isFavorites, savedById],
    );
    useMapMarkers(LAYER, markers, items.data ? id : null);

    const snapshot = (i: ListItemView): PlaceSnapshot => ({ place_id: i.place_id, name: i.name, category: i.category, lat: i.lat, lng: i.lng, thumbnail_url: i.thumbnail_url });

    const removeItem = (i: ListItemView) => {
        if (!list) return;
        if (isFavorites) {
            toggleFavorite(snapshot(i), true);
            return;
        }
        const vars = { listId: list.id, place: snapshot(i) };
        remove.mutate(vars);
        toast({
            title: `Removed ${i.name} from ${list.name}`,
            duration: 4000,
            action: (
                <ToastAction altText="Undo" onClick={() => add.mutate(vars, { onSuccess: () => toast({ title: `Restored ${i.name}`, duration: 1500 }) })}>
                    Undo
                </ToastAction>
            ),
        });
    };

    const toggleVisited = (i: ListItemView) =>
        updatePlace.mutate({
            placeId: i.place_id,
            data: { visited: !i.visited },
            message: i.visited ? `Removed ${i.name} from your journal` : `Marked ${i.name} as visited`,
            snapshot: { name: i.name, category: i.category, lat: i.lat, lng: i.lng, thumbnail_url: i.thumbnail_url },
        });

    const notFound = !list && (apiErrorStatus(items.error) === 404 || (lists.isSuccess && !items.data && items.isError));

    const header = (
        <SavedHeader
            back={{ to: Routes.saved.root, label: "Back to Saved" }}
            title={
                list ? (
                    <span className="flex items-center gap-2">
                        {isFavorites ? <Heart className="size-5 flex-none fill-favorite text-favorite" /> : list.emoji && <span aria-hidden>{list.emoji}</span>}
                        <span className="truncate">{list.name}</span>
                    </span>
                ) : items.isPending ? (
                    <Skeleton className="h-6 w-40" />
                ) : (
                    "List"
                )
            }
            view={view}
            onView={setView}
            actions={
                list && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="List actions">
                                <MoreHorizontal />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-60">
                            <DropdownMenuItem onSelect={() => navigate(recapPath({ list: list.id }))}>
                                <BookOpen className="size-4" /> Trip recap from this list
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!online} onSelect={() => navigate(`${Routes.routes.day_plan}?list=${list.id}`)}>
                                <CalendarClock className="size-4" /> Plan my day from this list
                            </DropdownMenuItem>
                            <DropdownMenuItem disabled={!online} onSelect={() => navigate(`${Routes.profile.offline}?list=${list.id}`)}>
                                <CloudDownload className="size-4" /> Download for offline
                            </DropdownMenuItem>
                            {!isFavorites && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem disabled={!online} onSelect={() => setRenaming(true)}>
                                        <Pencil className="size-4" /> Rename
                                    </DropdownMenuItem>
                                    <DropdownMenuItem disabled={!online} onSelect={() => setDeleting(true)} className="text-error focus:text-error">
                                        <Trash2 className="size-4" /> Delete list
                                    </DropdownMenuItem>
                                </>
                            )}
                            {!online && <DropdownMenuLabel className="caption font-normal text-muted-text">Some actions need a connection</DropdownMenuLabel>}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            }
        >
            {all.length > 0 && (
                <>
                    <SearchField className="mt-3" value={q} onChange={setQ} label={`Search ${isFavorites ? "favorites" : (list?.name ?? "this list")}`} />
                    <CategoryFilter categories={categories} selected={activeCategory} onChange={setCategory} />
                    <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="caption text-muted-text tabular-nums" aria-live="polite">
                            {filtered ? `${visible.length} of ${all.length} · ` : ""}
                            {all.length} saved · {visitedCount} visited
                        </span>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="sm" className="-mr-2 gap-1.5">
                                    <ArrowDownUp className="size-3.5" /> {getListItemSortLabel(effectiveSort)}
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                                <DropdownMenuRadioGroup value={effectiveSort} onValueChange={(v) => setSort(v as ListItemSort)}>
                                    {ListItemSortFormOptions.map((o) => {
                                        const needsLocation = o.id === ListItemSorts.DISTANCE && !from;
                                        return (
                                            <DropdownMenuRadioItem key={o.id} value={o.id} disabled={needsLocation}>
                                                {o.label}
                                                {needsLocation && <span className="caption ml-auto pl-3 text-muted-text">Needs location</span>}
                                            </DropdownMenuRadioItem>
                                        );
                                    })}
                                </DropdownMenuRadioGroup>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                    {effectiveSort === ListItemSorts.CUSTOM && !canDrag && visible.length > 1 && (
                        <OfflineHint className="mt-1">
                            {!online ? "You're offline — reordering needs a connection." : "Clear search and filters to drag places into order."}
                        </OfflineHint>
                    )}
                </>
            )}
        </SavedHeader>
    );

    let body;
    if (notFound) {
        body = (
            <EmptyState
                icon={Bookmark}
                title="List not found"
                description="It may have been deleted on another device."
                action={
                    <Button variant="secondary" onClick={() => navigate(Routes.saved.root)}>
                        Back to Saved
                    </Button>
                }
            />
        );
    } else if (items.isPending) {
        body = <RowsSkeleton />;
    } else if (items.isError && !items.data) {
        body = (
            <EmptyState
                icon={Bookmark}
                title="Couldn't load this list"
                description={online ? items.error.message : "You're offline and this list hasn't been opened on this device yet."}
                action={
                    online && (
                        <Button variant="secondary" onClick={() => void items.refetch()}>
                            <RotateCw /> Retry
                        </Button>
                    )
                }
            />
        );
    } else if (!all.length) {
        body = isFavorites ? (
            <EmptyState icon={Heart} title="No favorites yet" description="Tap the heart on any place to keep it here." />
        ) : (
            <EmptyState icon={Bookmark} title="This list is empty" description="Use “Save to list…” on any place to add it here." />
        );
    } else if (!visible.length) {
        body = (
            <EmptyState
                icon={SearchX}
                title="No matches"
                description="Try another search or category."
                action={
                    <Button
                        variant="secondary"
                        onClick={() => {
                            setQ("");
                            setCategory(null);
                        }}
                    >
                        Clear filters
                    </Button>
                }
            />
        );
    } else {
        const renderRow = (i: ListItemView, handle: HandleProps | null) => (
            <ListItemRow
                item={i}
                listName={list?.name ?? "this list"}
                isFavorites={isFavorites}
                units={units}
                hovered={hoveredId === i.place_id}
                handle={handle}
                onOpen={() => openPlaceSheet(setSearchParams, i.place_id)}
                onHover={(h) => setHovered(h ? i.place_id : null)}
                onToggleVisited={() => toggleVisited(i)}
                onRemove={() => removeItem(i)}
            />
        );
        body = (
            <>
                {canDrag ? (
                    <SortableList ids={visible.map((i) => i.place_id)} onReorder={(placeIds) => list && reorder.mutate({ listId: list.id, placeIds })}>
                        {visible.map((i) => (
                            <SortableItem key={i.place_id} id={i.place_id}>
                                {(handle) => renderRow(i, handle)}
                            </SortableItem>
                        ))}
                    </SortableList>
                ) : (
                    visible.map((i) => <Fragment key={i.place_id}>{renderRow(i, null)}</Fragment>)
                )}
                <p className="caption px-4 py-4 text-muted-text md:px-6">Place data © Google · Wikipedia (CC BY-SA)</p>
            </>
        );
    }

    return (
        <>
            {header}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{body}</div>

            {list && !isFavorites && <ListFormDialog open={renaming} onOpenChange={setRenaming} list={list} />}
            <ConfirmationDialog
                isOpen={deleting}
                onClose={() => setDeleting(false)}
                title={`Delete “${list?.name ?? ""}”?`}
                description="Only the list is removed. Its places stay in your other lists, and your notes and visited marks are kept."
                confirmText="Delete list"
                variant="destructive"
                isLoading={deleteList.isPending}
                onConfirm={() =>
                    list &&
                    deleteList.mutate(list.id, {
                        onSuccess: () => {
                            setDeleting(false);
                            navigate(Routes.saved.root, { replace: true });
                        },
                    })
                }
            />
        </>
    );
}

const RowsSkeleton = () => (
    <div aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex min-h-[88px] items-start gap-3 border-b border-hairline-soft px-4 py-3 md:px-6">
                <Skeleton className="size-16 rounded-[10px]" />
                <div className="flex-1">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="mt-2 h-3 w-1/2" />
                    <Skeleton className="mt-2.5 h-5 w-32" />
                </div>
            </div>
        ))}
    </div>
);
