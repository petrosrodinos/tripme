import type { FC } from "react";
import { openStatus, STATUS_TONE_CLASS } from "@/lib/format";
import type { OpenState } from "@/features/places/interfaces/places.interfaces";
import { cn } from "@/lib/utils";

/** "● Open · Closes 20:00" — tone colour plus text, never colour alone. */
export const OpenStatus: FC<{ state: OpenState | null | undefined; hoursKnown?: boolean; className?: string }> = ({ state, hoursKnown = true, className }) => {
    if (!hoursKnown || !state || state.open_now == null) return <span className={cn("text-muted-text", className)}>Hours unknown</span>;
    const s = openStatus(state);
    return (
        <span className={className}>
            <span className={cn("font-semibold", STATUS_TONE_CLASS[s.tone])}>● {s.label}</span>
            {s.detail && <span> · {s.detail}</span>}
        </span>
    );
};
