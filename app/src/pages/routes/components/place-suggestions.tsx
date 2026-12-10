import { useState, type FC } from "react";
import { LocateFixed, MapPin, X } from "lucide-react";
import { CommandItem, CommandList, Command } from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { useAutocomplete, useResolvePlace } from "@/features/places/hooks/use-places";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useOnline } from "@/hooks/use-online";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import type { RouteEndpoint } from "@/stores/active-route";
import { formatDistance } from "@/lib/format";
import { cn } from "@/lib/utils";
import { newSessionToken } from "../utils/route.utils";

interface PlaceSuggestionListProps {
    query: string;
    lang: string;
    near: LatLng | null;
    sessionToken: string;
    /** Offer "My location" first. */
    allowCurrent?: boolean;
    onPick: (endpoint: RouteEndpoint) => void;
    className?: string;
}

/**
 * Autocomplete suggestions (Google Places via the API) rendered as a Command list. Must sit inside a
 * `<Command shouldFilter={false}>` that also contains the focused input, so arrow keys / Enter work.
 */
export const PlaceSuggestionList: FC<PlaceSuggestionListProps> = ({ query, lang, near, sessionToken, allowCurrent, onPick, className }) => {
    const debounced = useDebouncedValue(query, 250);
    const online = useOnline();
    const { data, isFetching, error } = useAutocomplete(debounced, lang, sessionToken, near);
    const resolve = useResolvePlace();
    const trimmed = debounced.trim();
    const showCurrent = allowCurrent && (!query.trim() || CURRENT_LOCATION_LABEL.toLowerCase().startsWith(query.trim().toLowerCase()));

    if (!showCurrent && query.trim().length < 2) return null;

    const pick = (googlePlaceId: string) =>
        resolve.mutate(
            { googlePlaceId, lang },
            {
                onSuccess: (p) => onPick({ type: "place", label: p.name, lat: p.lat, lng: p.lng, place_id: p.id, google_place_id: p.google_place_id, category: p.category }),
            },
        );

    const itemClass = "flex min-h-14 cursor-pointer items-center gap-3 rounded-none border-t border-hairline-soft px-3 py-2.5 text-left first:border-t-0 data-[selected=true]:bg-surface-soft";

    return (
        <CommandList className={cn("mt-2 max-h-[320px] overflow-hidden overflow-y-auto rounded-xl border border-hairline bg-canvas", className)} aria-label="Suggestions">
            {showCurrent && (
                <CommandItem value="__current__" onSelect={() => onPick({ type: "current" })} className={itemClass}>
                    <LocateFixed className="size-5 flex-none text-user-location" />
                    <span className="text-[15px] font-medium text-ink">{CURRENT_LOCATION_LABEL}</span>
                </CommandItem>
            )}
            {!online && trimmed.length >= 2 && <div className="px-3 py-3.5 caption text-muted-text">Place search needs a connection.</div>}
            {online && trimmed.length >= 2 && isFetching && !data?.length && (
                <div className="space-y-2 p-3" aria-hidden>
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3 w-1/2" />
                </div>
            )}
            {online && error && <div className="px-3 py-3.5 caption text-error">{error.message}</div>}
            {online && trimmed.length >= 2 && !isFetching && !error && data && !data.length && <div className="px-3 py-3.5 caption text-muted-text">No matches. Try another name.</div>}
            {(data ?? []).map((s) => (
                <CommandItem key={s.google_place_id} value={s.google_place_id} disabled={resolve.isPending} onSelect={() => pick(s.google_place_id)} className={itemClass}>
                    <MapPin className={cn("size-5 flex-none text-muted-text", resolve.isPending && resolve.variables?.googlePlaceId === s.google_place_id && "animate-pulse text-primary")} />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-medium text-ink">{s.main_text}</div>
                        {s.secondary_text && <div className="truncate caption text-muted-text">{s.secondary_text}</div>}
                    </div>
                    {s.distance_m != null && <span className="caption flex-none text-muted-text tabular-nums">{formatDistance(s.distance_m)}</span>}
                </CommandItem>
            ))}
            {!!data?.length && <div className="px-3 pb-2 pt-1.5 text-[11px] text-muted-text">Powered by Google</div>}
        </CommandList>
    );
};

interface PlaceSearchFieldProps {
    value: RouteEndpoint | null;
    onChange: (value: RouteEndpoint | null) => void;
    lang: string;
    near: LatLng | null;
    placeholder: string;
    label: string;
    allowCurrent?: boolean;
    id?: string;
}

/** Stand-alone place field with inline suggestions (day planner form). */
export const PlaceSearchField: FC<PlaceSearchFieldProps> = ({ value, onChange, lang, near, placeholder, label, allowCurrent, id }) => {
    const [text, setText] = useState("");
    const [editing, setEditing] = useState(!value);
    const [token, setToken] = useState(newSessionToken);
    const display = value ? (value.type === "current" ? CURRENT_LOCATION_LABEL : value.label) : "";

    if (!editing && value) {
        return (
            <div className="flex h-11 items-center gap-2.5 rounded-[10px] bg-surface-soft pl-3 pr-1 text-base text-ink">
                {value.type === "current" ? <LocateFixed className="size-4 flex-none text-user-location" /> : <MapPin className="size-4 flex-none text-primary" />}
                <button type="button" id={id} className="min-w-0 flex-1 truncate text-left" onClick={() => setEditing(true)} aria-label={`${label}: ${display}. Change`}>
                    {display}
                </button>
                <button
                    type="button"
                    className="grid size-9 place-items-center rounded-full text-muted-text hover:bg-surface-card"
                    aria-label={`Clear ${label.toLowerCase()}`}
                    onClick={() => {
                        onChange(null);
                        setEditing(true);
                    }}
                >
                    <X className="size-4" />
                </button>
            </div>
        );
    }

    return (
        <Command shouldFilter={false} loop className="overflow-visible bg-transparent">
            <div className="flex h-11 items-center gap-2.5 rounded-[10px] border border-transparent bg-surface-soft pl-3 pr-1 focus-within:border-primary focus-within:bg-canvas focus-within:ring-[3px] focus-within:ring-primary/20">
                <MapPin className="size-4 flex-none text-muted-text" />
                <input
                    id={id}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={placeholder}
                    aria-label={label}
                    autoComplete="off"
                    className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted-text"
                />
                {value && (
                    <button type="button" className="grid size-9 place-items-center rounded-full text-muted-text hover:bg-surface-card" aria-label="Cancel" onClick={() => setEditing(false)}>
                        <X className="size-4" />
                    </button>
                )}
            </div>
            <PlaceSuggestionList
                query={text}
                lang={lang}
                near={near}
                sessionToken={token}
                allowCurrent={allowCurrent}
                onPick={(endpoint) => {
                    onChange(endpoint);
                    setText("");
                    setEditing(false);
                    setToken(newSessionToken());
                }}
            />
        </Command>
    );
};
