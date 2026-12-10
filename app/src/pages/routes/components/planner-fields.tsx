import { Fragment, useEffect, useRef, useState, type FC } from "react";
import { ArrowUpDown, LocateFixed, MapPin, Plus, X } from "lucide-react";
import { Command } from "@/components/ui/command";
import { Button } from "@/components/ui/button";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import type { PlaceSnapshot } from "@/features/lists/interfaces/lists.interfaces";
import type { RouteEndpoint } from "@/stores/active-route";
import { endpointLabel, newSessionToken } from "../utils/route.utils";
import { PlaceSuggestionList } from "./place-suggestions";
import { DragHandle, SortableList } from "./sortable-list";
import { cn } from "@/lib/utils";

type Editing = "origin" | "destination" | "stop" | null;

interface PlannerFieldsProps {
    origin: RouteEndpoint;
    destination: RouteEndpoint | null;
    stops: PlaceSnapshot[];
    maxStops: number;
    lang: string;
    near: LatLng | null;
    onOrigin: (endpoint: RouteEndpoint) => void;
    onDestination: (endpoint: RouteEndpoint | null) => void;
    onAddStop: (stop: PlaceSnapshot) => void;
    onRemoveStop: (placeId: string) => void;
    onReorderStops: (stops: PlaceSnapshot[]) => void;
    onSwap: () => void;
    /** Show "+ Add stop" below the fields. */
    showAddStop?: boolean;
}

const fieldClass =
    "flex h-11 items-center gap-2.5 rounded-[10px] border border-transparent bg-surface-soft pl-3 pr-1 text-base text-ink focus-within:border-primary focus-within:bg-canvas focus-within:ring-[3px] focus-within:ring-primary/20";
const iconBtn = "grid size-9 flex-none place-items-center rounded-full text-muted-text hover:bg-surface-card hover:text-ink";

/**
 * Route planner fields (mockup `plannerFields`): dotted rail with origin dot, stop dots and the
 * destination pin, autocomplete fields, draggable stops and a swap button.
 */
export const PlannerFields: FC<PlannerFieldsProps> = ({ origin, destination, stops, maxStops, lang, near, onOrigin, onDestination, onAddStop, onRemoveStop, onReorderStops, onSwap, showAddStop = true }) => {
    const [editing, setEditing] = useState<Editing>(destination ? null : "destination");
    const [text, setText] = useState("");
    const [token, setToken] = useState(newSessionToken);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (editing) inputRef.current?.focus({ preventScroll: true });
    }, [editing]);
    useEffect(() => {
        if (!destination && editing === null) setEditing("destination");
    }, [destination, editing]);

    const startEditing = (field: Editing) => {
        setText("");
        setEditing(field);
    };
    const finish = () => {
        setText("");
        setEditing(destination || editing !== "destination" ? null : "destination");
        setToken(newSessionToken());
    };

    const onPick = (endpoint: RouteEndpoint) => {
        if (editing === "origin") onOrigin(endpoint);
        else if (editing === "destination") onDestination(endpoint);
        else if (editing === "stop" && endpoint.type === "place" && endpoint.place_id) {
            onAddStop({ place_id: endpoint.place_id, name: endpoint.label, category: endpoint.category ?? "OTHER", lat: endpoint.lat, lng: endpoint.lng });
        }
        setText("");
        setToken(newSessionToken());
        setEditing(null);
    };

    const input = (placeholder: string, label: string) => (
        <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
                if (e.key === "Escape" && (editing !== "destination" || destination)) {
                    e.preventDefault();
                    finish();
                }
            }}
            placeholder={placeholder}
            aria-label={label}
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted-text"
        />
    );

    const addingStop = editing === "stop";
    const railStops = stops.length + (addingStop ? 1 : 0);

    return (
        <Command shouldFilter={false} loop className="overflow-visible rounded-none bg-transparent text-ink">
            <div className="flex items-stretch gap-2.5">
                {/* Rail */}
                <div className="flex w-4 flex-none flex-col items-center py-4" aria-hidden>
                    <span className="size-3 flex-none rounded-full border-2 border-white bg-user-location shadow-[0_0_0_1px_var(--color-user-location)]" />
                    {Array.from({ length: railStops }, (_, i) => (
                        <Fragment key={i}>
                            <span className="my-[3px] min-h-2.5 w-0 flex-1 border-l-2 border-dotted border-muted-soft" />
                            <span className="size-2.5 flex-none rounded-full border-2 border-muted-text" />
                        </Fragment>
                    ))}
                    <span className="my-[3px] min-h-2.5 w-0 flex-1 border-l-2 border-dotted border-muted-soft" />
                    <MapPin className="size-4 flex-none text-primary" />
                </div>

                {/* Fields */}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                    {editing === "origin" ? (
                        <div className={fieldClass}>
                            {input("Choose a starting point", "Starting point")}
                            <button type="button" className={iconBtn} aria-label="Cancel" onClick={finish}>
                                <X className="size-4" />
                            </button>
                        </div>
                    ) : (
                        <div className={fieldClass}>
                            <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => startEditing("origin")} aria-label={`Starting point: ${endpointLabel(origin)}. Change`}>
                                {endpointLabel(origin)}
                            </button>
                            {origin.type === "current" ? <LocateFixed className="mr-2.5 size-[18px] flex-none text-muted-text" /> : <span className="w-2" />}
                        </div>
                    )}

                    <SortableList
                        items={stops}
                        getId={(s) => s.place_id}
                        onReorder={onReorderStops}
                        renderItem={(s, _i, handle) => (
                            <div className={cn(fieldClass, "pl-0.5")}>
                                <DragHandle handle={handle} label={`Reorder ${s.name}`} />
                                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                                <button type="button" className={iconBtn} aria-label={`Remove stop ${s.name}`} onClick={() => onRemoveStop(s.place_id)}>
                                    <X className="size-4" />
                                </button>
                            </div>
                        )}
                    />

                    {addingStop && (
                        <div className={fieldClass}>
                            <span className="size-2.5 flex-none rounded-full border-2 border-muted-text" />
                            {input("Add a stop", "Add a stop")}
                            <button type="button" className={iconBtn} aria-label="Cancel" onClick={finish}>
                                <X className="size-4" />
                            </button>
                        </div>
                    )}

                    {editing === "destination" || !destination ? (
                        <div className={fieldClass}>
                            {input("Where to?", "Destination")}
                            {destination && (
                                <button type="button" className={iconBtn} aria-label="Cancel" onClick={finish}>
                                    <X className="size-4" />
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className={fieldClass}>
                            <button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => startEditing("destination")} aria-label={`Destination: ${endpointLabel(destination)}. Change`}>
                                {endpointLabel(destination)}
                            </button>
                            <button
                                type="button"
                                className={iconBtn}
                                aria-label="Clear destination"
                                onClick={() => {
                                    onDestination(null);
                                    startEditing("destination");
                                }}
                            >
                                <X className="size-4" />
                            </button>
                        </div>
                    )}
                </div>

                <div className="flex items-center">
                    <Button variant="ghost" size="icon" aria-label="Swap origin and destination" onClick={onSwap} disabled={!destination}>
                        <ArrowUpDown />
                    </Button>
                </div>
            </div>

            {editing && (
                <PlaceSuggestionList
                    query={text}
                    lang={lang}
                    near={near}
                    sessionToken={token}
                    allowCurrent={editing !== "stop" && !(editing === "origin" ? destination?.type === "current" : origin.type === "current")}
                    onPick={onPick}
                />
            )}

            {showAddStop && !addingStop && stops.length < maxStops && (
                <Button variant="ghost" className="mt-2 self-start px-2 text-primary hover:text-primary" onClick={() => startEditing("stop")}>
                    <Plus className="size-[18px]" /> Add stop <span className="caption text-muted-text">(up to {maxStops})</span>
                </Button>
            )}
        </Command>
    );
};
