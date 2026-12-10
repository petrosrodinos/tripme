import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string | number> {
    value: T;
    label: ReactNode;
    icon?: ReactNode;
}

interface SegmentedProps<T extends string | number> {
    value: T;
    options: SegmentedOption<T>[];
    onChange: (value: T) => void;
    label: string;
    className?: string;
    size?: "default" | "sm";
}

/** Pill segmented control (DESIGN.MD `seg`): raised white pill marks the active option. */
export function Segmented<T extends string | number>({ value, options, onChange, label, className, size = "default" }: SegmentedProps<T>) {
    return (
        <div role="radiogroup" aria-label={label} className={cn("flex rounded-full bg-surface-card p-[3px]", size === "sm" ? "h-9" : "h-10", className)}>
            {options.map((o) => {
                const on = o.value === value;
                return (
                    <button
                        key={String(o.value)}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => onChange(o.value)}
                        className={cn(
                            "flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-sm font-medium text-muted-text transition-all duration-200 ease-standard [&_svg]:size-4",
                            on ? "bg-surface-raised text-ink shadow-raised" : "hover:text-ink",
                        )}
                    >
                        {o.icon}
                        {o.label}
                    </button>
                );
            })}
        </div>
    );
}
