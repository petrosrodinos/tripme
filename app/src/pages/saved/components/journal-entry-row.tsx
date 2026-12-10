import { useState, type FC } from "react";
import { ImageOff, StickyNote } from "lucide-react";
import { CategoryMeta, PlaceRow } from "@/components/places/place-row";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import type { JournalEntry, JournalEntryPhoto } from "@/features/journal/interfaces/journal.interfaces";
import { formatDate } from "@/lib/format";

const MAX_PHOTOS = 4;

interface JournalEntryRowProps {
    entry: JournalEntry;
    hovered: boolean;
    onOpen: () => void;
    onHover: (hovered: boolean) => void;
}

/** Timeline entry: place, visit time, note and photos. Opening it edits note, date and photos in the place sheet. */
export const JournalEntryRow: FC<JournalEntryRowProps> = ({ entry, hovered, onOpen, onHover }) => {
    const photos = entry.photos.slice(0, MAX_PHOTOS);
    const more = entry.photos.length - photos.length;
    return (
        <PlaceRow
            name={entry.name}
            category={entry.category}
            thumbnailUrl={entry.thumbnail_url}
            hovered={hovered}
            onOpen={onOpen}
            onHover={onHover}
            meta={[
                <>
                    <CategoryMeta category={entry.category} label={getPlaceCategoryLabel(entry.category)} />
                    {entry.visited_at && ` · ${formatDate(entry.visited_at, { hour: "2-digit", minute: "2-digit" })}`}
                </>,
                entry.note ? (
                    <span className="flex items-start gap-1.5 text-sm font-normal text-body">
                        <StickyNote className="mt-0.5 size-3.5 flex-none text-muted-text" />
                        <span className="line-clamp-3 whitespace-pre-line">{entry.note}</span>
                    </span>
                ) : null,
                photos.length ? (
                    <span className="mt-1.5 flex gap-1.5" aria-label={`${entry.photos.length} photo${entry.photos.length === 1 ? "" : "s"}`}>
                        {photos.map((p, i) => (
                            <PhotoTile key={p.id} photo={p} more={i === photos.length - 1 && more > 0 ? more : 0} />
                        ))}
                    </span>
                ) : null,
            ]}
        />
    );
};

const PhotoTile: FC<{ photo: JournalEntryPhoto; more: number }> = ({ photo, more }) => {
    const [failed, setFailed] = useState(false);
    return (
        <span className="relative grid size-14 flex-none place-items-center overflow-hidden rounded-md bg-surface-card text-muted-text">
            {photo.url && !failed ? (
                <img src={photo.url} alt={photo.caption ?? ""} loading="lazy" decoding="async" onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
            ) : (
                <ImageOff className="size-4" />
            )}
            {more > 0 && <span className="absolute inset-0 grid place-items-center bg-black/50 text-sm font-semibold text-white">+{more}</span>}
        </span>
    );
};
