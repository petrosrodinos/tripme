import type { FC } from "react";
import { X } from "lucide-react";
import { todayInput } from "@/pages/saved/utils/journal.utils";

interface DateRangeFilterProps {
    from: string;
    to: string;
    onChange: (range: { from: string; to: string }) => void;
}

const fieldClass =
    "h-11 w-full min-w-0 rounded-[10px] border border-hairline bg-canvas px-3 text-base text-ink outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20";

/** From / to dates (inclusive). Either may be empty. */
export const DateRangeFilter: FC<DateRangeFilterProps> = ({ from, to, onChange }) => {
    const today = todayInput();
    return (
        <fieldset className="flex items-end gap-2">
            <legend className="sr-only">Visit dates</legend>
            <label className="min-w-0 flex-1">
                <span className="caption mb-1 block text-muted-text">From</span>
                <input type="date" value={from} max={to || today} onChange={(e) => onChange({ from: e.target.value, to })} className={fieldClass} />
            </label>
            <label className="min-w-0 flex-1">
                <span className="caption mb-1 block text-muted-text">To</span>
                <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => onChange({ from, to: e.target.value })} className={fieldClass} />
            </label>
            {(from || to) && (
                <button
                    type="button"
                    aria-label="Clear dates"
                    title="Clear dates"
                    onClick={() => onChange({ from: "", to: "" })}
                    className="grid size-11 flex-none place-items-center rounded-full text-muted-text hover:bg-surface-card hover:text-ink"
                >
                    <X className="size-5" />
                </button>
            )}
        </fieldset>
    );
};
