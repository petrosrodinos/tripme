import type { LucideIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { settingRowClass } from "./setting-row";
import { cn } from "@/lib/utils";

interface SettingSelectProps<T extends string> {
    icon: LucideIcon;
    label: string;
    value: T;
    options: { id: T; label: string }[];
    onChange: (value: T) => void;
    disabled?: boolean;
}

/** A setting row that is itself the trigger of a shadcn Select. */
export function SettingSelect<T extends string>({ icon: Icon, label, value, options, onChange, disabled }: SettingSelectProps<T>) {
    return (
        <Select value={value} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
            <SelectTrigger
                aria-label={label}
                className={cn(
                    settingRowClass,
                    "h-auto cursor-pointer justify-start rounded-none border-x-0 border-t-0 bg-transparent px-0 py-0 text-base shadow-none focus:ring-0 hover:bg-surface-soft/60 [&>span]:line-clamp-none [&>svg]:text-muted-text [&>svg]:opacity-100",
                )}
            >
                <Icon className="size-5 flex-none text-muted-text" />
                <span className="min-w-0 flex-1 text-left">{label}</span>
                <span className="truncate text-[15px] text-muted-text">
                    <SelectValue />
                </span>
            </SelectTrigger>
            <SelectContent align="end" className="min-w-[200px]">
                {options.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                        {o.label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}
