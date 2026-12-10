import { useRef, useState, type FC } from "react";
import type { PlacePhoto } from "@/features/places/interfaces/places.interfaces";
import { categoryStyle } from "@/config/categories";

const creditOf = (p: PlacePhoto) => {
    const names = p.attributions.map((a) => a.displayName ?? a.name).filter(Boolean);
    if (p.source === "wikipedia") return names.length ? `Image: ${names.join(", ")} · Wikimedia Commons` : "Image: Wikimedia Commons";
    return names.length ? `Photo: ${names.join(", ")} · Google` : "Photo: Google contributor";
};

/** 16:10 swipeable carousel with required photo attributions (§3.4, §4.2). */
export const PhotoCarousel: FC<{ photos: PlacePhoto[]; category: string; name: string }> = ({ photos, category, name }) => {
    const [index, setIndex] = useState(0);
    const [failed, setFailed] = useState<Set<number>>(new Set());
    const scroller = useRef<HTMLDivElement>(null);
    const style = categoryStyle(category);
    const Icon = style.icon;
    const visible = photos.filter((_, i) => !failed.has(i));

    if (!visible.length)
        return (
            <div
                className="mt-4 grid aspect-[16/10] place-items-center overflow-hidden rounded-[14px] text-white/90"
                style={{ background: `linear-gradient(135deg, ${style.color}, color-mix(in oklab, ${style.color} 50%, #000))` }}
                aria-label="No photos available"
            >
                <Icon className="size-14" />
            </div>
        );

    const current = photos[index] ?? photos[0];
    return (
        <div className="relative mt-4 aspect-[16/10] overflow-hidden rounded-[14px] bg-surface-strong">
            <div
                ref={scroller}
                className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
                onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
                aria-roledescription="carousel"
                aria-label={`Photos of ${name}`}
                tabIndex={0}
            >
                {photos.map((p, i) =>
                    failed.has(i) ? null : (
                        <div key={p.url} className="relative h-full flex-[0_0_100%] snap-start" aria-roledescription="slide" aria-label={`${i + 1} of ${photos.length}`}>
                            <img
                                src={p.url}
                                alt={i === 0 ? name : ""}
                                loading={i === 0 ? "eager" : "lazy"}
                                decoding="async"
                                onError={() => setFailed((s) => new Set(s).add(i))}
                                className="size-full object-cover"
                            />
                        </div>
                    ),
                )}
            </div>
            {visible.length > 1 && <span className="absolute right-2.5 top-2.5 rounded-full bg-black/45 px-2 py-0.5 text-xs font-medium text-white tabular-nums">{Math.min(index + 1, visible.length)} / {visible.length}</span>}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-b from-transparent to-black/55" />
            <span className="absolute bottom-2 left-3 right-3 truncate text-xs font-medium text-white/95">
                {current.attributions[0]?.uri ? (
                    <a href={current.attributions[0].uri} target="_blank" rel="noreferrer" className="pointer-events-auto hover:underline">
                        {creditOf(current)}
                    </a>
                ) : (
                    creditOf(current)
                )}
            </span>
        </div>
    );
};
