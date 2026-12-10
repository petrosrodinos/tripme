import type { FC } from "react";
import { Bookmark, BookmarkCheck, Navigation } from "lucide-react";
import type { TravelMode, Unit } from "@/features/users/interfaces/users.interfaces";
import { formatDistance } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MODE_ICON } from "../utils/mode-icons";

interface RouteBarProps {
    mode: TravelMode;
    title: string;
    subtitle: string;
    saved: boolean;
    onEdit: () => void;
    onSave: () => void;
    className?: string;
}

/** Phone route summary pinned to the top of the map (mockup `.route-bar`). Tapping it edits the route. */
export const RouteBar: FC<RouteBarProps> = ({ mode, title, subtitle, saved, onEdit, onSave, className }) => {
    const Icon = MODE_ICON[mode];
    return (
        <div className={cn("pointer-events-auto flex min-h-14 items-center gap-3 rounded-[20px] bg-surface-raised py-1.5 pl-2.5 pr-1.5 shadow-raised", className)}>
            <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-label={`Edit route: ${title}`}>
                <span className="grid size-9 flex-none place-items-center rounded-full bg-primary-soft text-primary-pressed">
                    <Icon className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-ink">{title}</span>
                    <span className="block truncate caption text-muted-text">{subtitle}</span>
                </span>
            </button>
            <button type="button" onClick={onSave} aria-label={saved ? "Save changes to this route" : "Save route"} className="grid size-11 flex-none place-items-center rounded-full text-ink hover:bg-surface-card">
                {saved ? <BookmarkCheck className="size-[18px] text-primary" /> : <Bookmark className="size-[18px]" />}
            </button>
        </div>
    );
};

/** "Next: Old Bridge — 1.2 km ahead" while following a route (§3.7). */
export const NextStopChip: FC<{ name: string; aheadM: number; units: Unit; onOpen?: () => void; className?: string }> = ({ name, aheadM, units, onOpen, className }) => (
    <button
        type="button"
        onClick={onOpen}
        aria-live="polite"
        className={cn("pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-canvas shadow-raised", className)}
    >
        <Navigation className="size-4 flex-none text-primary-bright" aria-hidden />
        <span className="truncate">
            Next: {name} — <span className="tabular-nums">{formatDistance(aheadM, units)}</span> ahead
        </span>
    </button>
);
