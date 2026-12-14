import type { FC } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { CommandItem, CommandList } from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { useAutocomplete, useResolvePlace } from "@/features/places/hooks/use-places";
import type { AutocompleteSuggestion, LatLng } from "@/features/places/interfaces/places.interfaces";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useOnline } from "@/hooks/use-online";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import type { RouteEndpoint } from "@/stores/active-route";
import { formatDistance } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface PlaceSuggestionListProps {
    query: string;
    lang: string;
    near: LatLng | null;
    sessionToken: string;
    /** Offer "My location" first. */
    allowCurrent?: boolean;
    /** Resolved to an internal place (routes, meeting points). */
    onPick?: (endpoint: RouteEndpoint) => void;
    /** Or the raw suggestion, for callers that resolve it themselves (forms that need the address). */
    onSuggestion?: (suggestion: AutocompleteSuggestion) => void;
    /** The suggestion being resolved by the caller (pulses). */
    pendingId?: string | null;
    className?: string;
}

/**
 * Autocomplete suggestions (Google Places via the API) rendered as a Command list. Must sit inside a
 * `<Command shouldFilter={false}>` that also contains the focused input, so arrow keys / Enter work.
 */
export const PlaceSuggestionList: FC<PlaceSuggestionListProps> = ({ query, lang, near, sessionToken, allowCurrent, onPick, onSuggestion, pendingId, className }) => {
    const debounced = useDebouncedValue(query, 250);
    const online = useOnline();
    const { data, isFetching, error } = useAutocomplete(debounced, lang, sessionToken, near);
    const resolve = useResolvePlace();
    const trimmed = debounced.trim();
    const showCurrent = allowCurrent && (!query.trim() || CURRENT_LOCATION_LABEL.toLowerCase().startsWith(query.trim().toLowerCase()));

    if (!showCurrent && query.trim().length < 2) return null;

    const busyId = pendingId ?? (resolve.isPending ? resolve.variables?.googlePlaceId : null);
    const pick = (suggestion: AutocompleteSuggestion) => {
        if (onSuggestion) return onSuggestion(suggestion);
        const googlePlaceId = suggestion.google_place_id;
        resolve.mutate(
            { googlePlaceId, lang },
            {
                onSuccess: (p) => onPick?.({ type: "place", label: p.name, lat: p.lat, lng: p.lng, place_id: p.id, google_place_id: p.google_place_id, category: p.category }),
            },
        );
    };

    const itemClass = "flex min-h-14 cursor-pointer items-center gap-3 rounded-none border-t border-hairline-soft px-3 py-2.5 text-left first:border-t-0 data-[selected=true]:bg-surface-soft";

    return (
        <CommandList className={cn("mt-2 max-h-[320px] overflow-hidden overflow-y-auto rounded-xl border border-hairline bg-canvas", className)} aria-label="Suggestions">
            {showCurrent && (
                <CommandItem value="__current__" onSelect={() => onPick?.({ type: "current" })} className={itemClass}>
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
                <CommandItem key={s.google_place_id} value={s.google_place_id} disabled={!!busyId} onSelect={() => pick(s)} className={itemClass}>
                    <MapPin className={cn("size-5 flex-none text-muted-text", busyId === s.google_place_id && "animate-pulse text-primary")} />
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
