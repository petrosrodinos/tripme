import type { FC } from "react";
import { Check } from "lucide-react";
import { categoryStyle } from "@/config/categories";
import { getPlaceCategoryChipLabel, getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";
import { cn } from "@/lib/utils";

/** Toggle chip with the category colour dot (filters). */
export const CategoryFilterChip: FC<{ category: PlaceCategory; selected: boolean; onToggle: () => void }> = ({ category, selected, onToggle }) => {
    const style = categoryStyle(category);
    return (
        <button
            type="button"
            aria-pressed={selected}
            onClick={onToggle}
            className={cn(
                "inline-flex h-9 flex-none items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-sm font-medium transition-colors",
                selected ? "border-primary bg-primary-soft text-primary-pressed" : "border-transparent bg-surface-card text-ink hover:bg-surface-strong",
            )}
        >
            <span className="size-2 rounded-full" style={{ background: style.color }} />
            {getPlaceCategoryChipLabel(category)}
            {selected && <Check className="size-3.5" />}
        </button>
    );
};

/** Static tinted chip with icon (place header). */
export const CategoryBadge: FC<{ category: PlaceCategory; className?: string }> = ({ category, className }) => {
    const style = categoryStyle(category);
    const Icon = style.icon;
    return (
        <span className={cn("inline-flex h-[26px] items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium", className)} style={{ background: `${style.color}24`, color: style.color }}>
            <Icon className="size-3.5" />
            {getPlaceCategoryLabel(category)}
        </span>
    );
};

/** "W" badge for Wikipedia-sourced places. */
export const SourceBadge: FC<{ title?: string }> = ({ title = "From Wikipedia" }) => (
    <span title={title} aria-label={title} className="ml-0.5 rounded border border-hairline bg-surface-card px-[5px] py-px text-[11px] font-semibold text-muted-text">
        W
    </span>
);
