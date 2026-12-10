import { forwardRef, type ReactNode } from "react";
import { Heart, Star } from "lucide-react";
import { categoryStyle } from "@/config/categories";
import { cn } from "@/lib/utils";
import { PlaceThumb } from "./place-thumb";

interface PlaceRowProps {
    name: string;
    category: string;
    thumbnailUrl?: string | null;
    /** Meta lines under the title (13 px muted). */
    meta?: ReactNode[];
    /** Content left of the title column instead of the thumbnail (e.g. numbered timeline node). */
    leading?: ReactNode;
    trailing?: ReactNode;
    hovered?: boolean;
    dim?: boolean;
    onOpen: () => void;
    onHover?: (hovered: boolean) => void;
    className?: string;
}

/** List row (DESIGN.MD): 64 px thumb, 2-line title, meta lines, trailing action. Whole row opens the place. */
export const PlaceRow = forwardRef<HTMLDivElement, PlaceRowProps>(({ name, category, thumbnailUrl, meta = [], leading, trailing, hovered, dim, onOpen, onHover, className }, ref) => (
    <div
        ref={ref}
        data-row
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
                e.preventDefault();
                onOpen();
            }
        }}
        onMouseEnter={() => onHover?.(true)}
        onMouseLeave={() => onHover?.(false)}
        className={cn(
            "flex min-h-[88px] cursor-pointer items-start gap-3 border-b border-hairline-soft px-4 py-3 outline-none transition-colors md:pl-6",
            "hover:bg-surface-soft focus-visible:bg-surface-soft focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
            hovered && "bg-surface-soft",
            className,
        )}
    >
        {leading ?? <PlaceThumb category={category} url={thumbnailUrl} dim={dim} />}
        <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-base font-semibold leading-snug text-ink">{name}</div>
            {meta.filter(Boolean).map((line, i) => (
                <div key={i} className="mt-[3px] text-[13px] font-medium leading-[1.45] text-muted-text tabular-nums [&_svg]:inline-block [&_svg]:align-[-2px]">
                    {line}
                </div>
            ))}
        </div>
        {trailing && (
            <div className="-mr-2.5 -mt-1.5 flex-none" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                {trailing}
            </div>
        )}
    </div>
));
PlaceRow.displayName = "PlaceRow";

export const CategoryMeta = ({ category, label }: { category: string; label: string }) => {
    const style = categoryStyle(category);
    const Icon = style.icon;
    return (
        <>
            <Icon className="mr-0.5 size-3.5" style={{ color: style.color }} />
            {label}
        </>
    );
};

export const RatingMeta = ({ rating, count }: { rating: number | null; count: number | null }) =>
    rating != null ? (
        <span className="inline-flex items-center gap-0.5">
            <Star className="size-[13px] fill-warning text-warning" />
            <span className="text-ink">{rating.toFixed(1)}</span>
            {count != null && <span>({count >= 1000 ? `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k` : count})</span>}
        </span>
    ) : null;

export const HeartButton = ({ saved, onToggle, name }: { saved: boolean; onToggle: () => void; name: string }) => (
    <button
        type="button"
        aria-pressed={saved}
        aria-label={saved ? `Remove ${name} from Favorites` : `Save ${name} to Favorites`}
        onClick={onToggle}
        className={cn("grid size-11 place-items-center rounded-full transition-colors hover:bg-surface-card", saved ? "text-favorite" : "text-muted-text")}
    >
        <Heart className={cn("size-5", saved && "fill-current [animation:tm-pop_.3s_var(--ease-standard)]")} />
    </button>
);
