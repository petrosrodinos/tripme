import { forwardRef } from "react";
import { Search, X } from "lucide-react";
import { useExploreStore } from "@/stores/explore";
import { useSheetStore } from "@/stores/sheet";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { PhotoLookupButton } from "./photo-lookup";

interface SearchBoxProps {
    variant: "panel" | "map";
    className?: string;
}

/** Search field: in the side panel on desktop, floating over the map on phones (§3.14). */
export const SearchBox = forwardRef<HTMLInputElement, SearchBoxProps>(({ variant, className }, ref) => {
    const q = useExploreStore((s) => s.q);
    const setQ = useExploreStore((s) => s.setQ);
    const focusInput = () => (document.getElementById(`search-${variant}`) as HTMLInputElement | null)?.focus();
    return (
        <div
            role="search"
            className={cn(
                "flex items-center gap-1 pl-3.5 pr-1",
                variant === "map" ? "h-12 rounded-[20px] bg-surface-raised shadow-raised" : "h-11 rounded-md border border-hairline bg-canvas focus-within:border-primary focus-within:ring-[3px] focus-within:ring-primary/20",
                className,
            )}
        >
            <Search className={cn("flex-none text-muted-text", variant === "map" ? "size-5 text-ink" : "size-[18px]")} />
            <input
                ref={ref}
                id={`search-${variant}`}
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onFocus={() => variant === "map" && useSheetStore.getState().snap === "peek" && q && useSheetStore.getState().setSnap("half")}
                onKeyDown={(e) => {
                    if (e.key === "Escape") {
                        setQ("");
                        (e.target as HTMLInputElement).blur();
                    }
                    if (e.key === "Enter" && variant === "map") {
                        useSheetStore.getState().setSnap("half");
                        (e.target as HTMLInputElement).blur();
                    }
                }}
                placeholder="Search places"
                aria-label="Search places"
                autoComplete="off"
                enterKeyHint="search"
                className="h-full min-w-0 flex-1 bg-transparent px-1.5 text-base text-ink outline-none placeholder:text-muted-text [&::-webkit-search-cancel-button]:hidden"
            />
            {q ? (
                <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="grid size-10 flex-none place-items-center rounded-full text-muted-text hover:bg-surface-card hover:text-ink">
                    <X className="size-[18px]" />
                </button>
            ) : (
                variant === "panel" && <Kbd className="mr-1">/</Kbd>
            )}
            <PhotoLookupButton onSearchInstead={focusInput} />
        </div>
    );
});
SearchBox.displayName = "SearchBox";

