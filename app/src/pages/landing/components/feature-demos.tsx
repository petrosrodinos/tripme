import type { FC } from "react";
import { Car, CloudRain, Clock, ExternalLink, Sparkles } from "lucide-react";
import { categoryStyle } from "@/config/categories";
import { cn } from "@/lib/utils";
import { DAY_PLAN, ROUTE_STOPS } from "../content";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

const CategoryDot: FC<{ category: PlaceCategory; size?: "sm" | "md" }> = ({ category, size = "md" }) => {
    const style = categoryStyle(category);
    const Icon = style.icon;
    return (
        <span className={cn("grid flex-none place-items-center rounded-full text-white", size === "md" ? "size-8" : "size-6")} style={{ background: style.color }} aria-hidden="true">
            <Icon className={size === "md" ? "size-4" : "size-3.5"} />
        </span>
    );
};

/** A place conversation: one question, a cited answer. */
export const AskDemo: FC = () => (
    <div className="flex flex-col gap-3 rounded-xl bg-surface-card p-4 md:p-6">
        <div className="flex items-center gap-3 pb-2">
            <CategoryDot category="CULTURE" />
            <div>
                <p className="title-sm text-ink">Odeon of Herodes Atticus</p>
                <p className="caption text-muted-text">Conversation, started yesterday</p>
            </div>
        </div>
        <p className="max-w-[85%] self-end rounded-xl rounded-br-xs bg-ink px-4 py-3 text-[16px] leading-normal text-canvas">Can I go inside when there's no show on?</p>
        <div className="max-w-[92%] rounded-xl rounded-bl-xs bg-canvas px-4 py-3">
            <p className="summary-text text-body">
                Not into the seating. The theatre only opens to ticket holders on performance nights, mostly June to September. During the day you can look down into it from the path up to the Acropolis, which gives you the full view.
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 caption text-primary">
                <span className="inline-flex items-center gap-1">
                    <ExternalLink className="size-3.5" aria-hidden="true" /> Athens Epidaurus Festival
                </span>
                <span className="inline-flex items-center gap-1">
                    <ExternalLink className="size-3.5" aria-hidden="true" /> Wikipedia
                </span>
            </p>
        </div>
        <p className="max-w-[85%] self-end rounded-xl rounded-br-xs bg-ink px-4 py-3 text-[16px] leading-normal text-canvas">Anything on this Saturday?</p>
        <p className="flex items-center gap-1.5 caption text-muted-text">
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" /> Searching the web
            <span className="motion-safe:animate-[tm-blink_1s_steps(1)_infinite]">…</span>
        </p>
    </div>
);

/** Route POI timeline: numbered nodes in route order. */
export const RouteDemo: FC = () => (
    <div className="rounded-xl border border-hairline bg-canvas p-4 md:p-6">
        <div className="flex items-baseline justify-between gap-3 border-b border-hairline pb-4">
            <div>
                <p className="title-md text-ink">Athens to Delphi</p>
                <p className="caption text-muted-text num">182 km, about 2 h 20 min</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-card px-3 py-1.5 caption text-ink">
                <Car className="size-3.5" aria-hidden="true" /> Drive
            </span>
        </div>
        <ol className="relative mt-4 flex flex-col gap-5 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-0.5 before:bg-hairline">
            {ROUTE_STOPS.map((stop, i) => (
                <li key={stop.name} className="relative flex gap-4">
                    <span className="z-10 grid size-7 flex-none place-items-center rounded-full border-2 border-canvas bg-primary-bright text-[13px] font-bold text-white num">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                        <p className="caption text-muted-text num">km {stop.km}</p>
                        <p className="flex items-center gap-2 title-sm text-ink">
                            <CategoryDot category={stop.category} size="sm" />
                            {stop.name}
                        </p>
                        <p className="mt-0.5 caption text-muted-text">
                            {stop.offRoute}, {stop.detour.toLowerCase()}
                        </p>
                    </div>
                </li>
            ))}
        </ol>
    </div>
);

/** Timed day plan that bends around weather and hours. */
export const DayPlanDemo: FC = () => (
    <div className="rounded-xl bg-ink p-4 text-canvas md:p-6 dark:bg-surface-card dark:text-ink">
        <div className="flex items-center justify-between gap-3 pb-4">
            <p className="title-md">Saturday afternoon in Athens</p>
            <span className="inline-flex items-center gap-1.5 caption opacity-80">
                <CloudRain className="size-4" aria-hidden="true" /> Showers 14–16
            </span>
        </div>
        <ol className="flex flex-col">
            {DAY_PLAN.map((stop) => (
                <li key={stop.time} className="grid grid-cols-[56px_1fr] gap-3 border-t border-canvas/15 py-3 dark:border-hairline">
                    <span className="title-sm num">{stop.time}</span>
                    <div className="flex min-w-0 items-start gap-3">
                        <CategoryDot category={stop.category} size="sm" />
                        <div className="min-w-0">
                            <p className="text-[16px] font-medium leading-snug">{stop.name}</p>
                            <p className={cn("mt-0.5 flex items-center gap-1.5 caption", stop.tone ? "font-semibold" : "opacity-75")}>
                                {stop.tone === "info" && <CloudRain className="size-3.5" aria-hidden="true" />}
                                {stop.tone === "warning" && <Clock className="size-3.5" aria-hidden="true" />}
                                {stop.note}
                            </p>
                        </div>
                    </div>
                </li>
            ))}
        </ol>
    </div>
);
