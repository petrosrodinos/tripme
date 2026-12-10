import type { FC } from "react";
import { X } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { todayInput } from "@/pages/saved/utils/journal.utils";

interface DateRangeFilterProps {
    from: string;
    to: string;
    onChange: (range: { from: string; to: string }) => void;
}

/** From / to dates (inclusive). Either may be empty. */
export const DateRangeFilter: FC<DateRangeFilterProps> = ({ from, to, onChange }) => {
    const today = todayInput();
    return (
        <fieldset className="flex items-end gap-2">
            <legend className="sr-only">Visit dates</legend>
            <div className="min-w-0 flex-1">
                <span className="caption mb-1 block text-muted-text">From</span>
                <DatePicker value={from} max={to || today} onChange={(v) => onChange({ from: v, to })} placeholder="Any date" />
            </div>
            <div className="min-w-0 flex-1">
                <span className="caption mb-1 block text-muted-text">To</span>
                <DatePicker value={to} min={from || undefined} max={today} onChange={(v) => onChange({ from, to: v })} placeholder="Any date" />
            </div>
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
