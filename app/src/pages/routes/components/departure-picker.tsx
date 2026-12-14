import { useState, type FC } from "react";
import { DatePicker } from "@/components/ui/date-picker";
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

    const setDeparture = (day: string, time: string) => {
        const d = new Date(`${day}T${time}`);
        if (Number.isNaN(d.getTime())) return;
        const clamped = Math.min(Math.max(d.getTime(), Date.now()), Date.now() + ROUTE_LIMITS.maxDepartureDaysAhead * 86_400_000 - 60_000);
        onChange(new Date(clamped).toISOString());
    };

    return (
        <div className="flex flex-col gap-2">
            <Segmented size="sm" label="Departure time" value={mode} onChange={change} options={DepartureFormOptions.map((o) => ({ value: o.id, label: o.label }))} />
            {mode === DepartureModes.AT && (
                <div className="grid grid-cols-[1fr_auto] gap-2">
                    <DatePicker
                        aria-label="Departure date"
                        value={value && future ? toLocalInputValue(new Date(value)).slice(0, 10) : ""}
                        min={min.slice(0, 10)}
                        max={max.slice(0, 10)}
                        onChange={(day) => setDeparture(day, value && future ? toLocalInputValue(new Date(value)).slice(11) : min.slice(11))}
                    />
                    <input
                        type="time"
                        aria-label="Departure time"
                        placeholder="09:00"
                        value={value && future ? toLocalInputValue(new Date(value)).slice(11) : ""}
                        onChange={(e) => e.target.value && setDeparture(value && future ? toLocalInputValue(new Date(value)).slice(0, 10) : min.slice(0, 10), e.target.value)}
                        className="h-11 rounded-[10px] border border-hairline bg-canvas px-3 text-base text-ink tabular-nums focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20"
                    />
                </div>
            )}
        </div>
    );
};
