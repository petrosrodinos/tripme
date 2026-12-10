import type { FC } from "react";
import { ArrowDownUp, SlidersHorizontal } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuCheckboxItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Overline } from "@/components/ui/overline";
import { CategoryFilterChip } from "@/components/places/category-chip";
import { FILTER_CATEGORIES, RADIUS_OPTIONS, type NearbySort, type PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { toggleCategory } from "@/lib/categories";
import { NearbySortFormOptions, getNearbySortLabel } from "@/config/constants/dropdowns/places/nearby-sort-form.options";
import { useLists } from "@/features/lists/hooks/use-lists";
import { useExploreFilters } from "@/features/places/hooks/use-explore";
import { cn } from "@/lib/utils";
import { useExploreStore, SavedFilters } from "@/stores/explore";
import { formatRadius } from "@/lib/format";
import type { Unit } from "@/features/users/interfaces/users.interfaces";


/** "N selected": category chips plus indoor-only and saved-places filters that are switched on. */
const SelectedCount: FC<{ className?: string }> = ({ className }) => {
    const { selectedCategories, indoorOnly, savedFilter } = useExploreFilters();
    const count = selectedCategories.length + (indoorOnly ? 1 : 0) + (savedFilter !== SavedFilters.ALL ? 1 : 0);
    if (!count) return null;
    return (
        <span className={cn("flex-none whitespace-nowrap caption text-muted-text tabular-nums", className)} aria-live="polite">
            {count} selected
        </span>
    );
};

export const CategoryChips: FC<{ selected: PlaceCategory[]; categories?: PlaceCategory[]; scroll?: boolean }> = ({ selected, categories = FILTER_CATEGORIES, scroll }) => {
    const setCategories = useExploreStore((s) => s.setCategories);
    return (
        <div className={scroll ? "no-scrollbar flex items-center gap-2 overflow-x-auto px-4 pb-3" : "flex flex-wrap items-center gap-2"} role="group" aria-label="Categories">
            <SelectedCount className={scroll ? "" : "w-full"} />
            {categories.map((c) => (
                <CategoryFilterChip
                    key={c}
                    category={c}
                    selected={selected.includes(c)}
                    onToggle={() => setCategories(toggleCategory(selected, c))}
                />
            ))}
        </div>
    );
};

export const RadiusControl: FC<{ radius: number; units: Unit; onChange: (r: number) => void }> = ({ radius, units, onChange }) => (
    <Segmented label="Radius" value={radius} onChange={onChange} options={RADIUS_OPTIONS.map((r) => ({ value: r, label: formatRadius(r, units) }))} />
);

/** Saved-places filter: all, hide saved, or one list. */
const SavedFilterSelect: FC = () => {
    const savedFilter = useExploreStore((s) => s.savedFilter);
    const setSavedFilter = useExploreStore((s) => s.setSavedFilter);
    const { data: lists } = useLists();
    return (
        <Select value={savedFilter} onValueChange={setSavedFilter}>
            <SelectTrigger aria-label="Saved places" className="h-11 rounded-md">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem value={SavedFilters.ALL}>All places</SelectItem>
                <SelectItem value={SavedFilters.HIDE}>Hide places I've saved</SelectItem>
                {(lists ?? []).map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                        Only “{l.name}”
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
};

interface FiltersSheetProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    categories: PlaceCategory[];
    radius: number;
    sort: NearbySort;
    units: Unit;
    count: number;
    onRadius: (r: number) => void;
}

/** Mobile filters (bottom sheet, §5.1). */
export const FiltersSheet: FC<FiltersSheetProps> = ({ open, onOpenChange, categories, radius, sort, units, count, onRadius }) => {
    const setSort = useExploreStore((s) => s.setSort);
    const indoorOnly = useExploreStore((s) => s.indoorOnly);
    const setIndoorOnly = useExploreStore((s) => s.setIndoorOnly);
    const reset = useExploreStore((s) => s.reset);
    return (
        <Dialog open={open} onOpenChange={onOpenChange} closeOnOutsideClick>
            <DialogContent className="gap-0 p-0 sm:p-0">
                <DialogHeader className="px-5 pb-2 pt-5">
                    <DialogTitle className="font-sans text-lg">Filters</DialogTitle>
                </DialogHeader>
                <div className="px-5 pb-5">
                    <Overline>Categories</Overline>
                    <div className="mt-3">
                        <CategoryChips selected={categories} />
                    </div>
                    <Overline className="mt-6">Radius</Overline>
                    <div className="mt-3">
                        <RadiusControl radius={radius} units={units} onChange={onRadius} />
                    </div>
                    <Overline className="mt-6">Sort by</Overline>
                    <Segmented className="mt-3" label="Sort by" value={sort} onChange={setSort} options={NearbySortFormOptions.map((o) => ({ value: o.id, label: o.label }))} />
                    <Overline className="mt-6">Saved places</Overline>
                    <div className="mt-3">
                        <SavedFilterSelect />
                    </div>
                    <label className="mt-5 flex min-h-11 items-center justify-between gap-3 text-[15px]">
                        Indoor places only
                        <Switch checked={indoorOnly} onCheckedChange={setIndoorOnly} />
                    </label>
                </div>
                <div className="flex gap-2 border-t border-hairline px-4 py-3">
                    <Button variant="ghost" onClick={reset}>
                        Reset
                    </Button>
                    <Button className="flex-1" onClick={() => onOpenChange(false)}>
                        Show {count} place{count === 1 ? "" : "s"}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

/** Desktop sort menu. */
export const SortMenu: FC<{ sort: NearbySort; compact?: boolean }> = ({ sort, compact }) => {
    const setSort = useExploreStore((s) => s.setSort);
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant={compact ? "secondary" : "ghost"} size="sm" className="gap-1.5">
                    {compact ? (
                        <>
                            <ArrowDownUp className="size-3.5" /> Sort
                        </>
                    ) : (
                        <>
                            {getNearbySortLabel(sort)} <ArrowDownUp className="size-3.5" />
                        </>
                    )}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
                <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as NearbySort)}>
                    {NearbySortFormOptions.map((o) => (
                        <DropdownMenuRadioItem key={o.id} value={o.id}>
                            {o.label}
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

/** Desktop "more filters" menu: saved places and indoor only. */
export const MoreFiltersMenu: FC = () => {
    const savedFilter = useExploreStore((s) => s.savedFilter);
    const setSavedFilter = useExploreStore((s) => s.setSavedFilter);
    const indoorOnly = useExploreStore((s) => s.indoorOnly);
    const setIndoorOnly = useExploreStore((s) => s.setIndoorOnly);
    const { data: lists } = useLists();
    const active = savedFilter !== SavedFilters.ALL || indoorOnly;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="relative gap-1.5" aria-label="More filters">
                    <SlidersHorizontal className="size-3.5" /> <span className="hidden lg:inline">Filters</span>
                    {active && <span className="absolute right-1 top-1.5 size-2 rounded-full bg-primary" />}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuCheckboxItem checked={indoorOnly} onCheckedChange={(v) => setIndoorOnly(!!v)}>
                    Indoor places only
                </DropdownMenuCheckboxItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Saved places</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={savedFilter} onValueChange={setSavedFilter}>
                    <DropdownMenuRadioItem value={SavedFilters.ALL}>All places</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value={SavedFilters.HIDE}>Hide places I've saved</DropdownMenuRadioItem>
                    {(lists ?? []).map((l) => (
                        <DropdownMenuRadioItem key={l.id} value={l.id}>
                            Only “{l.name}”
                        </DropdownMenuRadioItem>
                    ))}
                </DropdownMenuRadioGroup>
            </DropdownMenuContent>
        </DropdownMenu>
    );
};

