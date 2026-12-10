import { useState, type FC } from "react";
import { CalendarDays, ImageOff, MapPin, StickyNote } from "lucide-react";
import { PlaceThumb } from "@/components/places/place-thumb";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import type { JournalRecap, RecapPlace } from "@/features/journal/interfaces/journal.interfaces";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatDateRange } from "@/pages/saved/utils/journal.utils";

interface RecapDocumentProps {
    recap: JournalRecap;
    /** Print copy: eager images, no app chrome, black-on-white. */
    print?: boolean;
}

/** Trip recap (§3.12): static map, places in visit order with dates, notes and the first photo. */
export const RecapDocument: FC<RecapDocumentProps> = ({ recap, print }) => {
    const visited = recap.places.filter((p) => p.visited_at).length;
    const range = formatDateRange(recap.from, recap.to);
    return (
        <article className={cn("flex flex-col", print && "mx-auto max-w-[720px] bg-white p-2 text-[#141413]")}>
            <header>
                <div className="overline">TripMe · Trip recap</div>
                <h1 className="display-lg mt-1.5">{recap.title}</h1>
                <p className="caption mt-1.5 flex flex-wrap items-center gap-x-1.5 text-muted-text tabular-nums">
                    {range && (
                        <>
                            <CalendarDays className="size-3.5" /> {range} ·
                        </>
                    )}
                    {recap.places.length} place{recap.places.length === 1 ? "" : "s"}
                    {visited !== recap.places.length && ` · ${visited} visited`}
                </p>
            </header>

            {recap.static_map ? (
                <figure className="mt-4 break-inside-avoid">
                    <img src={recap.static_map} alt={`Map of ${recap.places.length} places`} className="aspect-[16/9] w-full rounded-lg border border-hairline object-cover" />
                    <figcaption className="caption mt-1 text-muted-text">
                        Numbers match the list below{recap.places.length > 9 ? " (first 9 numbered)" : ""}. Map data © Google
                    </figcaption>
                </figure>
            ) : (
                <p className="caption mt-4 flex items-center gap-1.5 rounded-lg bg-surface-card px-3 py-3 text-muted-text">
                    <ImageOff className="size-4" /> The map image isn't available right now.
                </p>
            )}

            <ol className="mt-5 flex flex-col">
                {recap.places.map((p) => (
                    <RecapItem key={p.place_id} place={p} print={print} />
                ))}
            </ol>

            <footer className="caption mt-6 border-t border-hairline pt-3 text-muted-text">
                Made with TripMe on {formatDate(new Date())} · Place data © Google · Wikipedia (CC BY-SA)
            </footer>
        </article>
    );
};

const RecapItem: FC<{ place: RecapPlace; print?: boolean }> = ({ place, print }) => {
    const [failed, setFailed] = useState(false);
    const where = [place.city, place.country].filter(Boolean).join(", ");
    return (
        <li className="flex break-inside-avoid gap-3 border-b border-hairline-soft py-3.5 last:border-b-0">
            <span className="mt-0.5 grid size-7 flex-none place-items-center rounded-full bg-ink text-[13px] font-semibold text-canvas tabular-nums print:bg-[#141413] print:text-white">
                {place.index}
            </span>
            <div className="min-w-0 flex-1">
                <h2 className="place-title text-lg">{place.name}</h2>
                <p className="caption mt-0.5 text-muted-text">
                    {getPlaceCategoryLabel(place.category)}
                    {where && (
                        <>
                            {" · "}
                            <MapPin className="inline size-3 align-[-1px]" /> {where}
                        </>
                    )}
                </p>
                <p className="caption mt-0.5 tabular-nums text-muted-text">
                    {place.visited_at ? `Visited ${formatDate(place.visited_at, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}` : "Not visited yet"}
                </p>
                {place.note && (
                    <p className="mt-1.5 flex gap-1.5 text-[15px] leading-snug text-body">
                        <StickyNote className="mt-1 size-3.5 flex-none text-muted-text" />
                        <span className="whitespace-pre-line">{place.note}</span>
                    </p>
                )}
            </div>
            {place.photo_url && !failed ? (
                <img
                    src={place.photo_url}
                    alt={`Photo at ${place.name}`}
                    loading={print ? "eager" : "lazy"}
                    onError={() => setFailed(true)}
                    className="size-20 flex-none rounded-[10px] object-cover md:size-24"
                />
            ) : (
                <PlaceThumb category={place.category} size={print ? 80 : 64} />
            )}
        </li>
    );
};
