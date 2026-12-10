import type { FC } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { visitDurationOptionsFor } from "@/config/constants/dropdowns/routes/visit-duration-form.options";

/** Visit length for one stop (5 min – 6 h). */
export const VisitDurationSelect: FC<{ value: number; onChange: (minutes: number) => void; name: string; disabled?: boolean }> = ({ value, onChange, name, disabled }) => (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))} disabled={disabled}>
        <SelectTrigger aria-label={`Visit length at ${name}`} className="h-8 w-auto gap-1 rounded-full border-hairline px-2.5 text-[13px] font-medium tabular-nums">
            <SelectValue />
        </SelectTrigger>
        <SelectContent>
            {visitDurationOptionsFor(value).map((o) => (
                <SelectItem key={o.id} value={String(o.id)}>
                    {o.label}
                </SelectItem>
            ))}
        </SelectContent>
    </Select>
);
