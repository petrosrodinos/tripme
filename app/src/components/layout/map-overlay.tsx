import type { FC, ReactNode } from "react";
import { createPortal } from "react-dom";
import { useMapOverlayNode } from "./sheet-context";
import { useSheetStore } from "@/stores/sheet";
import { cn } from "@/lib/utils";

/** Renders floating map controls (search bar, FABs, banners) over the shared map. */
export const MapOverlay: FC<{ children: ReactNode }> = ({ children }) => {
    const node = useMapOverlayNode();
    return node ? createPortal(children, node) : null;
};

/**
 * Bottom-right FAB column: 16 px above the sheet on phones (moves with it, hidden at full),
 * bottom-right of the map on larger screens.
 */
export const MapFabs: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => {
    const snap = useSheetStore((s) => s.snap);
    const hidden = snap === "full" || snap === "page";
    return (
        <div
            className={cn(
                "pointer-events-auto absolute right-4 z-20 flex flex-col gap-3 transition-[bottom,opacity] duration-[280ms] ease-standard",
                "bottom-[calc(var(--nav-h)+var(--sheet-h)+16px)] md:bottom-6",
                hidden && "pointer-events-none opacity-0 md:pointer-events-auto md:opacity-100",
                className,
            )}
        >
            {children}
        </div>
    );
};

/** Top-of-map stack (search bar, banners) — hidden on phones when the sheet covers the map. */
export const MapTop: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => {
    const snap = useSheetStore((s) => s.snap);
    const hidden = snap === "full" || snap === "page";
    return (
        <div
            className={cn(
                "pointer-events-none absolute inset-x-4 top-[calc(env(safe-area-inset-top)+12px)] z-20 flex flex-col items-stretch gap-2 transition-opacity md:left-4 md:right-20 md:top-4 md:items-start",
                hidden && "opacity-0 md:opacity-100",
                className,
            )}
        >
            {children}
        </div>
    );
};

export const MapFab: FC<{ label: string; onClick: () => void; active?: boolean; badge?: boolean; children: ReactNode }> = ({ label, onClick, active, badge, children }) => (
    <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onClick}
        className={cn("relative grid size-12 place-items-center rounded-full bg-surface-raised text-ink shadow-raised transition-colors hover:bg-surface-soft", active && "text-user-location")}
    >
        {children}
        {badge && <span className="absolute right-2.5 top-2.5 size-[9px] rounded-full border-2 border-surface-raised bg-primary" />}
    </button>
);
