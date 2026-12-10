import { useEffect, useRef, useState, type FC } from "react";
import { Camera, Check, ImagePlus, Trash2 } from "lucide-react";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useDeletePlacePhoto, usePlacePhotos, useUpdateUserPlace, useUploadPlacePhoto } from "@/features/journal/hooks/use-journal";
import { JOURNAL_MAX_PHOTOS_PER_PLACE, NOTE_MAX_LENGTH, type JournalPhoto } from "@/features/journal/interfaces/journal.interfaces";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { useOnline } from "@/hooks/use-online";
import { resizeImage } from "@/lib/image";
import { cn } from "@/lib/utils";

const toDateInput = (iso: string | null) => (iso ? new Date(iso).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));

/** Private note, visited state + date, and journal photos for a place (§3.12). Works offline except photos. */
export const JournalSection: FC<{ place: PlaceDetails }> = ({ place }) => {
    const state = place.user_state;
    const update = useUpdateUserPlace();
    const online = useOnline();
    const [note, setNote] = useState(state.note ?? "");
    const lastSaved = useRef(state.note ?? "");

    // Another device or the server changed the note: follow it unless the user is mid-edit.
    useEffect(() => {
        if ((state.note ?? "") !== lastSaved.current && note === lastSaved.current) {
            setNote(state.note ?? "");
            lastSaved.current = state.note ?? "";
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.note]);

    // Autosave the note 800 ms after typing stops.
    useEffect(() => {
        if (note === lastSaved.current) return;
        const t = setTimeout(() => {
            lastSaved.current = note;
            update.mutate({ placeId: place.id, data: { note: note.trim() ? note : null } });
        }, 800);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [note, place.id]);

    const toggleVisited = () =>
        update.mutate({
            placeId: place.id,
            data: { visited: !state.visited },
            message: state.visited ? "Removed from your journal" : `Marked ${place.name} as visited`,
        });

    return (
        <section className="mt-6">
            <Overline>My note</Overline>
            <textarea
                value={note}
                maxLength={NOTE_MAX_LENGTH}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Add a note for later…"
                aria-label="Private note"
                className="mt-2 min-h-[72px] w-full resize-y rounded-[10px] border border-hairline bg-canvas px-3 py-2.5 text-base leading-[1.45] text-ink outline-none placeholder:text-muted-text focus:border-primary focus:ring-[3px] focus:ring-primary/20"
            />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                    <button
                        type="button"
                        onClick={toggleVisited}
                        aria-pressed={state.visited}
                        className={cn("inline-flex min-h-11 items-center gap-2 text-[15px] font-medium", state.visited ? "text-success" : "text-muted-text hover:text-ink")}
                    >
                        <span className={cn("grid size-[22px] place-items-center rounded-full border-2", state.visited ? "border-success bg-success text-white" : "border-hairline")}>
                            {state.visited && <Check className="size-3.5" strokeWidth={3} />}
                        </span>
                        {state.visited ? "Visited" : "Mark as visited"}
                    </button>
                    {state.visited && (
                        <label className="inline-flex items-center gap-1.5 text-sm text-muted-text">
                            on
                            <input
                                type="date"
                                value={toDateInput(state.visited_at)}
                                max={new Date().toISOString().slice(0, 10)}
                                onChange={(e) =>
                                    e.target.value &&
                                    update.mutate({ placeId: place.id, data: { visited: true, visited_at: new Date(`${e.target.value}T12:00:00`).toISOString() }, message: "Visit date updated" })
                                }
                                aria-label="Visit date"
                                className="h-9 rounded-md border border-hairline bg-canvas px-2 text-sm text-ink tabular-nums"
                            />
                        </label>
                    )}
                </div>
                <span className="caption text-muted-text tabular-nums">
                    {note.length}/{NOTE_MAX_LENGTH}
                </span>
            </div>
            {(state.visited || state.photo_count > 0) && <JournalPhotos placeId={place.id} online={online} />}
        </section>
    );
};

const JournalPhotos: FC<{ placeId: string; online: boolean }> = ({ placeId, online }) => {
    const { data: photos, isLoading } = usePlacePhotos(placeId, online);
    const upload = useUploadPlacePhoto();
    const remove = useDeletePlacePhoto();
    const inputRef = useRef<HTMLInputElement>(null);
    const [toDelete, setToDelete] = useState<JournalPhoto | null>(null);
    const count = photos?.length ?? 0;
    const full = count >= JOURNAL_MAX_PHOTOS_PER_PLACE;

    return (
        <div className="mt-4">
            <div className="flex items-center justify-between">
                <Overline>
                    <Camera /> My photos {photos && <span className="tabular-nums">· {count}/{JOURNAL_MAX_PHOTOS_PER_PLACE}</span>}
                </Overline>
            </div>
            {!online ? (
                <p className="mt-2 text-sm text-muted-text">Photos need a connection.</p>
            ) : isLoading ? (
                <div className="mt-2 flex gap-2">
                    <Skeleton className="size-20 rounded-[10px]" />
                    <Skeleton className="size-20 rounded-[10px]" />
                </div>
            ) : (
                <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1">
                    {photos?.map((p) => (
                        <div key={p.id} className="group relative size-20 flex-none overflow-hidden rounded-[10px] bg-surface-strong">
                            <a href={p.url} target="_blank" rel="noreferrer">
                                <img src={p.url} alt={p.caption ?? "Journal photo"} loading="lazy" className="size-full object-cover" />
                            </a>
                            <button
                                type="button"
                                onClick={() => setToDelete(p)}
                                aria-label="Delete photo"
                                className="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/55 text-white"
                            >
                                <Trash2 className="size-3.5" />
                            </button>
                        </div>
                    ))}
                    {!full && (
                        <button
                            type="button"
                            onClick={() => inputRef.current?.click()}
                            disabled={upload.isPending}
                            className="grid size-20 flex-none place-items-center rounded-[10px] border border-dashed border-hairline text-muted-text hover:bg-surface-soft hover:text-ink disabled:opacity-50"
                            aria-label="Add photo"
                        >
                            {upload.isPending ? <Skeleton className="size-full rounded-[10px]" /> : <ImagePlus className="size-6" />}
                        </button>
                    )}
                </div>
            )}
            <p className="mt-1 caption text-muted-text">Private — only you can see your photos.</p>
            <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                className="hidden"
                onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    const photo = await resizeImage(file, 2048, 0.88).catch(() => file);
                    upload.mutate({ placeId, photo });
                }}
            />
            <ConfirmationDialog
                isOpen={!!toDelete}
                onClose={() => setToDelete(null)}
                onConfirm={() => toDelete && remove.mutate({ placeId, photoId: toDelete.id }, { onSettled: () => setToDelete(null) })}
                title="Delete this photo?"
                description="It's removed from your journal for good."
                confirmText="Delete photo"
                variant="destructive"
                isLoading={remove.isPending}
            />
        </div>
    );
};
