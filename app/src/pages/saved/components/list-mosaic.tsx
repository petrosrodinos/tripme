import type { FC } from "react";
import { Heart } from "lucide-react";
import { PlaceThumb } from "@/components/places/place-thumb";
import type { PlaceList } from "@/features/lists/interfaces/lists.interfaces";

/** 2×2 thumbnail mosaic of a list's newest places (§3.6); Favorites carries a heart badge. */
export const ListMosaic: FC<{ list: PlaceList }> = ({ list }) => (
    <div className="relative grid size-16 flex-none grid-cols-2 gap-0.5 overflow-hidden rounded-[10px] bg-surface-card">
        {Array.from({ length: 4 }, (_, i) => {
            const tile = list.mosaic[i];
            return tile ? (
                <PlaceThumb key={i} category={tile.category} url={tile.thumbnail_url} size={31} className="rounded-none" />
            ) : (
                <span key={i} className="bg-surface-strong/60" />
            );
        })}
        {!list.mosaic.length && (
            <span className="absolute inset-0 grid place-items-center text-2xl">
                {list.is_default ? <Heart className="size-6 text-favorite" /> : (list.emoji ?? "📍")}
            </span>
        )}
        {list.is_default && list.mosaic.length > 0 && (
            <span className="absolute bottom-1 right-1 grid size-5 place-items-center rounded-full bg-surface-raised shadow-raised">
                <Heart className="size-3 fill-favorite text-favorite" />
            </span>
        )}
    </div>
);
