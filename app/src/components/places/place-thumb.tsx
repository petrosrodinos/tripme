import { useState, type FC } from "react";
import { categoryStyle } from "@/config/categories";
import { cn } from "@/lib/utils";

interface PlaceThumbProps {
    category: string;
    url?: string | null;
    size?: number;
    dim?: boolean;
    className?: string;
}

/** Square photo thumbnail, falling back to a category-colour gradient tile with its icon. */
export const PlaceThumb: FC<PlaceThumbProps> = ({ category, url, size = 64, dim, className }) => {
    const [failed, setFailed] = useState(false);
    const style = categoryStyle(category);
    const Icon = style.icon;
    return (
        <div
            className={cn("relative grid flex-none place-items-center overflow-hidden rounded-[10px] text-white", dim && "opacity-60", className)}
            style={{ width: size, height: size, background: `linear-gradient(135deg, ${style.color}, color-mix(in oklab, ${style.color} 55%, #000))` }}
        >
            {url && !failed ? (
                <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
            ) : (
                <>
                    <span className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgba(255,255,255,.28),transparent_55%)]" />
                    <Icon style={{ width: size * 0.4, height: size * 0.4 }} />
                </>
            )}
        </div>
    );
};
