import type { FC } from "react";
import { CategoryFilterChip } from "@/components/places/category-chip";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

interface CategoryFilterProps {
    categories: PlaceCategory[];
    selected: PlaceCategory | null;
    onChange: (category: PlaceCategory | null) => void;
}

/** One-category filter as a scrolling chip row; tapping the selected chip clears it. */
export const CategoryFilter: FC<CategoryFilterProps> = ({ categories, selected, onChange }) =>
    categories.length > 1 ? (
        <div role="group" aria-label="Filter by category" className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 md:-mx-6 md:px-6">
            {categories.map((c) => (
                <CategoryFilterChip key={c} category={c} selected={selected === c} onToggle={() => onChange(selected === c ? null : c)} />
            ))}
        </div>
    ) : null;
