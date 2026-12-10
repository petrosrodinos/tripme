import type { FC } from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface SearchFieldProps {
    value: string;
    onChange: (value: string) => void;
    label: string;
    className?: string;
}

/** 44 px search input with a leading icon and a clear button (mockup `.input`). */
export const SearchField: FC<SearchFieldProps> = ({ value, onChange, label, className }) => (
    <div
        role="search"
        className={cn(
            "flex h-11 items-center gap-2.5 rounded-[10px] border border-hairline bg-canvas pl-3.5 pr-1 transition-[border,box-shadow] focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20",
            className,
        )}
    >
        <Search className="size-[18px] flex-none text-muted-text" />
        <input
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={label}
            aria-label={label}
            autoComplete="off"
            enterKeyHint="search"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted-text [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
            <button type="button" aria-label="Clear search" onClick={() => onChange("")} className="grid size-9 flex-none place-items-center rounded-full text-muted-text hover:bg-surface-card hover:text-ink">
                <X className="size-4" />
            </button>
        )}
    </div>
);
