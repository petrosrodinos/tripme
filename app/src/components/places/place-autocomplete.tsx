import { useState, type FC } from "react";
import { MapPin, X } from "lucide-react";
import { Command } from "@/components/ui/command";
import { useLookupPlaceAddress } from "@/features/places/hooks/use-places";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { cn } from "@/lib/utils";
import { useActiveLocation } from "@/stores/location";
import { newSessionToken, toPickedPlace, type PickedPlace } from "@/lib/places";
import { PlaceSuggestionList } from "./place-suggestion-list";

interface PlaceAutocompleteProps {
    value: PickedPlace | null;
    onChange: (value: PickedPlace | null) => void;
    placeholder: string;
    /** Accessible name of the search box. */
    label: string;
    /** Bias suggestions here (else the device's location). */
    near?: LatLng | null;
    /** Also fetch the address in the country's own language (hotel card). */
    local?: boolean;
    disabled?: boolean;
    id?: string;
    "aria-invalid"?: boolean;
    "aria-describedby"?: string;
}

/**
 * The shared place field for forms (Google Places autocomplete via the API): search a place or an address,
 * pick it, and the form gets its name, postal address and coordinates. No typing coordinates by hand.
 * Works inside `<FormControl>` (id / aria props go to the search box).
 */
export const PlaceAutocomplete: FC<PlaceAutocompleteProps> = ({ value, onChange, placeholder, label, near, local, disabled, id, ...aria }) => {
    const prefs = usePreferences();
    const here = useActiveLocation();
    const lookup = useLookupPlaceAddress();
    const [text, setText] = useState("");
    const [editing, setEditing] = useState(!value);
    const [token, setToken] = useState(newSessionToken);

    if (!editing && value) {
        const sub = value.address && value.address !== value.name ? value.address : value.lat != null && value.lng != null ? `${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}` : "No map location yet: search it again";
        return (
            <div className={cn("flex min-h-14 w-full min-w-0 items-center [contain:inline-size] gap-3 rounded-[10px] border border-hairline bg-surface-soft py-2 pl-3 pr-1", aria["aria-invalid"] && "border-error")}>
                <MapPin className={cn("size-5 flex-none", value.lat != null ? "text-primary" : "text-muted-text")} />
                <button type="button" id={id} disabled={disabled} className="min-w-0 flex-1 text-left outline-none disabled:opacity-60" onClick={() => setEditing(true)} aria-label={`${label}: ${value.name}. Change`} {...aria}>
                    <span className="block truncate text-[15px] font-medium text-ink">{value.name}</span>
                    <span className="block truncate text-[13px] text-muted-text">{sub}</span>
                </button>
                <button
                    type="button"
                    disabled={disabled}
                    className="grid size-9 flex-none place-items-center rounded-full text-muted-text hover:bg-surface-card"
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
        <Command shouldFilter={false} loop className="h-auto min-w-0 overflow-visible bg-transparent [contain:inline-size]">
            <div
                className={cn(
                    "flex h-11 items-center gap-2.5 rounded-[10px] border border-hairline bg-canvas pl-3 pr-1 focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20",
                    aria["aria-invalid"] && "border-error",
                )}
            >
                <MapPin className="size-4 flex-none text-muted-text" />
                <input
                    id={id}
                    value={text}
                    disabled={disabled || lookup.isPending}
                    onChange={(e) => setText(e.target.value)}
                    placeholder={placeholder}
                    aria-label={label}
                    autoComplete="off"
                    className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted-text"
                    {...aria}
                />
                {value && (
                    <button type="button" className="grid size-9 place-items-center rounded-full text-muted-text hover:bg-surface-card" aria-label="Keep the current place" onClick={() => setEditing(false)}>
                        <X className="size-4" />
                    </button>
                )}
            </div>
            <PlaceSuggestionList
                query={text}
                lang={prefs.language}
                near={near ?? here}
                sessionToken={token}
                pendingId={lookup.isPending ? lookup.variables?.googlePlaceId : null}
                onSuggestion={(s) =>
                    lookup.mutate(
                        { googlePlaceId: s.google_place_id, lang: prefs.language, local },
                        {
                            onSuccess: (p) => {
                                onChange(toPickedPlace(p));
                                setText("");
                                setEditing(false);
                                setToken(newSessionToken());
                            },
                        },
                    )
                }
            />
        </Command>
    );
};
