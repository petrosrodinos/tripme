import { useState, type FC } from "react";
import { LocateFixed, MapPin, X } from "lucide-react";
import { Command } from "@/components/ui/command";
import { PlaceSuggestionList } from "@/components/places/place-suggestion-list";
import { newSessionToken } from "@/lib/places";
import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import { CURRENT_LOCATION_LABEL } from "@/config/constants/dropdowns/routes/route-kind.options";
import type { RouteEndpoint } from "@/stores/active-route";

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

export { PlaceSuggestionList };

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
        <Command shouldFilter={false} loop className="h-auto overflow-visible bg-transparent">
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
