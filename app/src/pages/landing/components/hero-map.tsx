import { useEffect, useState, type FC } from "react";
import { Sparkles } from "lucide-react";
import { categoryStyle } from "@/config/categories";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { CategoryBadge } from "@/components/places/category-chip";
import { Overline } from "@/components/ui/overline";
import { usePrefersReducedMotion } from "../hooks/use-prefers-reduced-motion";
import { DEMO_PLACES, MAP_SIZE, USER_POS, type DemoPlace } from "../content";
import { cn } from "@/lib/utils";

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

/** Reveals text word by word, the way the app streams a fresh summary. */
const useStreamedText = (text: string, enabled: boolean) => {
    const words = text.split(" ");
    const [count, setCount] = useState(enabled ? 0 : words.length);
    useEffect(() => {
        if (!enabled) {
            setCount(words.length);
            return;
        }
        setCount(0);
        const id = window.setInterval(() => {
            setCount((c) => {
                if (c >= words.length) {
                    window.clearInterval(id);
                    return c;
                }
                return c + 1;
            });
        }, 28);
        return () => window.clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text, enabled]);
    return { shown: words.slice(0, count).join(" "), done: count >= words.length };
};

/** Hand-drawn base map of Plaka: contour hills, streets, the garden. Colours follow the theme tokens. */
const BaseMap: FC = () => (
    <svg viewBox={`0 0 ${MAP_SIZE.w} ${MAP_SIZE.h}`} className="absolute inset-0 size-full" aria-hidden="true">
        <rect width={MAP_SIZE.w} height={MAP_SIZE.h} fill="var(--surface-soft)" />

        {/* National Garden */}
        <path d="M478 40 L600 26 L600 300 L496 286 C486 210 480 120 478 40Z" fill="var(--color-cat-nature)" opacity=".16" />
        {/* Filopappou pines */}
        <ellipse cx="140" cy="378" rx="128" ry="86" fill="var(--color-cat-nature)" opacity=".1" />

        {/* Contours: Acropolis */}
        <g fill="none" stroke="var(--muted-soft)" strokeWidth="1" opacity=".55">
            {[0, 1, 2, 3, 4].map((i) => (
                <ellipse key={i} cx="254" cy="204" rx={128 - i * 22} ry={88 - i * 15} transform="rotate(-8 254 204)" />
            ))}
            {[0, 1, 2, 3].map((i) => (
                <ellipse key={`f${i}`} cx="140" cy="378" rx={104 - i * 22} ry={66 - i * 14} transform="rotate(12 140 378)" />
            ))}
        </g>
        <ellipse cx="254" cy="204" rx="40" ry="24" transform="rotate(-8 254 204)" fill="var(--surface-strong)" />

        {/* Streets: casing then fill */}
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <g stroke="var(--hairline)" strokeWidth="13">
                <path id="tm-areopagitou" d="M40 318 C140 336 240 338 312 306 S430 248 478 236" />
                <path d="M478 0 L478 480" />
                <path d="M478 236 L392 480" />
                <path d="M404 250 L356 480" />
                <path d="M0 34 L478 22" />
                <path id="tm-adrianou" d="M168 92 C260 70 360 70 478 58" />
                <path d="M54 70 C92 150 92 236 40 318" />
            </g>
            <g stroke="var(--hairline-soft)" strokeWidth="7">
                <path d="M300 112 L478 96" />
                <path d="M340 134 L478 132" />
                <path d="M362 28 L384 204" />
                <path d="M424 24 L436 196" />
                <path d="M336 132 C362 170 380 200 404 250" />
            </g>
            <g stroke="var(--canvas)" strokeWidth="9">
                <path d="M40 318 C140 336 240 338 312 306 S430 248 478 236" />
                <path d="M478 0 L478 480" />
                <path d="M478 236 L392 480" />
                <path d="M404 250 L356 480" />
                <path d="M0 34 L478 22" />
                <path d="M168 92 C260 70 360 70 478 58" />
                <path d="M54 70 C92 150 92 236 40 318" />
            </g>
            <g stroke="var(--canvas)" strokeWidth="4">
                <path d="M300 112 L478 96" />
                <path d="M340 134 L478 132" />
                <path d="M362 28 L384 204" />
                <path d="M424 24 L436 196" />
                <path d="M336 132 C362 170 380 200 404 250" />
            </g>
        </g>

        {/* Museum footprint */}
        <rect x="306" y="346" width="58" height="40" rx="3" transform="rotate(-14 335 366)" fill="var(--surface-strong)" />

        <g fill="var(--muted-text)" fontFamily="var(--font-serif)" fontStyle="italic" fontSize="11" letterSpacing=".4">
            <text>
                <textPath href="#tm-areopagitou" startOffset="12%">
                    Dionysiou Areopagitou
                </textPath>
            </text>
            <text>
                <textPath href="#tm-adrianou" startOffset="30%">
                    Adrianou
                </textPath>
            </text>
            <text x="488" y="420" transform="rotate(90 488 420)">
                Amalias
            </text>
        </g>

        {/* 1 km radius around the user */}
        <circle cx={USER_POS.x} cy={USER_POS.y} r="250" fill="var(--color-primary-bright)" fillOpacity=".05" stroke="var(--color-primary-bright)" strokeWidth="1.5" strokeDasharray="5 6" />
    </svg>
);

const UserDot: FC = () => (
    <span className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left: pct(USER_POS.x, MAP_SIZE.w), top: pct(USER_POS.y, MAP_SIZE.h) }} aria-hidden="true">
        <span className="absolute inset-0 rounded-full bg-user-location motion-safe:animate-[tm-pulse_2s_ease-out_infinite]" />
        <span className="relative block size-4 rounded-full border-[3px] border-white bg-user-location shadow-marker" />
    </span>
);

const Pin: FC<{ place: DemoPlace; index: number; selected: boolean; onSelect: () => void }> = ({ place, index, selected, onSelect }) => {
    const style = categoryStyle(place.category);
    const Icon = style.icon;
    return (
        <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            aria-label={`${place.name}, ${getPlaceCategoryLabel(place.category).toLowerCase()}, ${place.distance}`}
            className={cn("group absolute -translate-x-1/2 -translate-y-full rounded-full motion-safe:animate-[tm-drop_.42s_var(--ease-standard)_both]", selected && "z-10")}
            style={{ left: pct(place.x, MAP_SIZE.w), top: pct(place.y, MAP_SIZE.h), animationDelay: `${300 + index * 90}ms` }}
        >
            <span className={cn("tm-marker block", selected ? "is-selected" : "group-hover:[&_.tm-pin]:size-[42px]")}>
                <span className="tm-pin" style={{ background: style.color }}>
                    <span>
                        <Icon className={selected ? "size-[22px]" : "size-[18px]"} strokeWidth={2.25} />
                    </span>
                </span>
            </span>
        </button>
    );
};

const PlaceCard: FC<{ place: DemoPlace; stream: boolean }> = ({ place, stream }) => {
    const { shown, done } = useStreamedText(place.summary, stream);
    return (
        <article className="flex flex-col gap-4 p-5 md:p-6" aria-labelledby="hero-place-name">
            <header className="flex flex-col gap-2">
                <h3 id="hero-place-name" className="place-title text-ink">
                    {place.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2 caption text-muted-text">
                    <CategoryBadge category={place.category} />
                    <span className="num">
                        {place.distance}, {place.walk}
                    </span>
                </div>
            </header>
            <section className="rounded-lg bg-surface-card p-4">
                <Overline>
                    <Sparkles aria-hidden="true" /> In short
                </Overline>
                <div className="relative mt-2">
                    {/* Reserve the full height so the card doesn't jump while text streams in. */}
                    <p className="summary-text invisible" aria-hidden="true">
                        {place.summary}
                    </p>
                    <p className="summary-text absolute inset-0 text-body" aria-hidden="true">
                        {shown}
                        {!done && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[3px] bg-primary motion-safe:animate-[tm-blink_1s_steps(1)_infinite]" />}
                    </p>
                    <p className="sr-only">{place.summary}</p>
                </div>
                <p className="mt-3 caption text-muted-text">
                    AI-generated summary, may contain mistakes. Sources: {place.sources.join(", ")}
                </p>
            </section>
        </article>
    );
};

/** Live demo of the core loop: pins around you, tap one, read why it matters. Laid out like the desktop app: panel + map. */
export const HeroMap: FC = () => {
    const reduced = usePrefersReducedMotion();
    const [selectedId, setSelectedId] = useState(DEMO_PLACES[0].id);
    const place = DEMO_PLACES.find((p) => p.id === selectedId) ?? DEMO_PLACES[0];

    return (
        <figure>
            <div className="flex flex-col-reverse overflow-hidden rounded-xl border border-hairline bg-canvas shadow-dialog md:grid md:grid-cols-[minmax(340px,5fr)_8fr]">
                <div className="border-hairline md:border-r" aria-live="polite">
                    <PlaceCard key={place.id} place={place} stream={!reduced} />
                </div>
                <div role="group" aria-label="Map of Plaka, Athens, with nearby sights" className="relative aspect-[5/4] w-full bg-surface-soft">
                    <BaseMap />
                    <UserDot />
                    {DEMO_PLACES.map((p, i) => (
                        <Pin key={p.id} place={p} index={i} selected={p.id === selectedId} onSelect={() => setSelectedId(p.id)} />
                    ))}
                    <span className="absolute left-3 top-3 rounded-full bg-surface-raised px-3 py-1.5 caption text-ink shadow-raised num">7 places within 1 km</span>
                </div>
            </div>
            <figcaption className="mt-3 caption text-muted-text">Plaka, Athens. Tap a pin to read about it.</figcaption>
        </figure>
    );
};
