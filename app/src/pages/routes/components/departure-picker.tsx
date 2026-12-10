import { useState, type FC } from "react";
import { Segmented } from "@/components/ui/segmented";
import { DepartureFormOptions, DepartureModes, type DepartureMode } from "@/config/constants/dropdowns/routes/departure-form.options";
import { ROUTE_LIMITS } from "@/features/routes/interfaces/routes.interfaces";
import { toLocalInputValue } from "../utils/route.utils";

interface DeparturePickerProps {
    /** ISO "Leave at…" time, or null for "Leave now". */
    value: string | null;
    onChange: (value: string | null) => void;
}

/** "Leave now" (default) or "Leave at…" up to 7 days ahead (§3.8). Entered in this device's time. */
export const DeparturePicker: FC<DeparturePickerProps> = ({ value, onChange }) => {
    const future = !!value && new Date(value).getTime() > Date.now();
    const [mode, setMode] = useState<DepartureMode>(future ? DepartureModes.AT : DepartureModes.NOW);
    const min = toLocalInputValue(new Date());
    const max = toLocalInputValue(new Date(Date.now() + ROUTE_LIMITS.maxDepartureDaysAhead * 86_400_000 - 60_000));

    const change = (next: DepartureMode) => {
        setMode(next);
        if (next === DepartureModes.NOW) onChange(null);
        else if (!future) {
            const d = new Date(Date.now() + 60 * 60_000);
            d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
            onChange(d.toISOString());
        }
    };

    return (
        <div className="flex flex-col gap-2">
            <Segmented size="sm" label="Departure time" value={mode} onChange={change} options={DepartureFormOptions.map((o) => ({ value: o.id, label: o.label }))} />
            {mode === DepartureModes.AT && (
                <input
                    type="datetime-local"
                    aria-label="Departure date and time"
                    value={value && future ? toLocalInputValue(new Date(value)) : ""}
                    min={min}
                    max={max}
                    onChange={(e) => {
                        if (!e.target.value) return;
                        const d = new Date(e.target.value);
                        if (Number.isNaN(d.getTime())) return;
                        const clamped = Math.min(Math.max(d.getTime(), Date.now()), Date.now() + ROUTE_LIMITS.maxDepartureDaysAhead * 86_400_000 - 60_000);
                        onChange(new Date(clamped).toISOString());
                    }}
                    className="h-11 w-full rounded-[10px] border border-hairline bg-canvas px-3 text-base text-ink tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
                />
            )}
        </div>
    );
};
