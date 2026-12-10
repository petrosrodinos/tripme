import type { FC } from "react";
import { BookmarkMinus, StickyNote } from "lucide-react";
import { CategoryMeta, HeartButton, PlaceRow } from "@/components/places/place-row";
import { PlaceThumb } from "@/components/places/place-thumb";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import type { Unit } from "@/features/users/interfaces/users.interfaces";
import { formatAgo, formatDistance } from "@/lib/format";
import type { ListItemView } from "@/pages/saved/utils/list-items.utils";
import { DragHandle, type HandleProps } from "./sortable";
import { VisitedToggle } from "./visited-toggle";

interface ListItemRowProps {
    item: ListItemView;
    listName: string;
    isFavorites: boolean;
    units: Unit;
    hovered: boolean;
    handle?: HandleProps | null;
    onOpen: () => void;
    onHover: (hovered: boolean) => void;
    onToggleVisited: () => void;
    onRemove: () => void;
}

/** Saved place row (mockup `favRow`): meta, one-line note preview, visited toggle; visited rows dim the thumb. */
export const ListItemRow: FC<ListItemRowProps> = ({ item, listName, isFavorites, units, hovered, handle, onOpen, onHover, onToggleVisited, onRemove }) => (
    <PlaceRow
        name={item.name}
        category={item.category}
        hovered={hovered}
        onOpen={onOpen}
        onHover={onHover}
        className={handle ? "pl-1 md:pl-2" : undefined}
        leading={
            <div className="flex flex-none items-start">
                {handle && <DragHandle handle={handle} label={`Reorder ${item.name}`} className="mt-2.5" />}
                <PlaceThumb category={item.category} url={item.thumbnail_url} dim={item.visited} />
            </div>
        }
        meta={[
            <>
                <CategoryMeta category={item.category} label={getPlaceCategoryLabel(item.category)} />
                {item.distance != null && ` · ${formatDistance(item.distance, units)}`} · Saved {formatAgo(item.added_at)}
            </>,
            item.note ? (
                <span className="flex items-start gap-1.5 text-sm font-normal">
                    <StickyNote className="mt-0.5 size-3.5 flex-none" />
                    <span className="line-clamp-1">{item.note}</span>
                </span>
            ) : null,
            <VisitedToggle visited={item.visited} name={item.name} onToggle={onToggleVisited} />,
        ]}
        trailing={
            isFavorites ? (
                <HeartButton saved name={item.name} onToggle={onRemove} />
            ) : (
                <button
                    type="button"
                    onClick={onRemove}
                    aria-label={`Remove ${item.name} from ${listName}`}
                    title={`Remove from ${listName}`}
                    className="grid size-11 place-items-center rounded-full text-muted-text transition-colors hover:bg-surface-card hover:text-ink"
                >
                    <BookmarkMinus className="size-5" />
                </button>
            )
        }
    />
);
