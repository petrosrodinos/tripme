import { useState, type FC, type ReactNode } from "react";
import { Accessibility, ChevronDown, ChevronUp, Clock, ExternalLink, Globe, History, MapPin, Phone, Star, Sunset } from "lucide-react";
import { Overline } from "@/components/ui/overline";
import { OpenStatus } from "@/components/places/open-status";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { formatAgo, formatLocalTime } from "@/lib/format";
import { sunTimes } from "@/lib/sun";
import { cn } from "@/lib/utils";

const PRICE: Record<string, string> = {
    PRICE_LEVEL_FREE: "Free",
    PRICE_LEVEL_INEXPENSIVE: "€",
    PRICE_LEVEL_MODERATE: "€€",
    PRICE_LEVEL_EXPENSIVE: "€€€",
    PRICE_LEVEL_VERY_EXPENSIVE: "€€€€",
};

const Row: FC<{ icon: ReactNode; children: ReactNode; trailing?: ReactNode; href?: string }> = ({ icon, children, trailing, href }) => {
    const inner = (
        <>
            <span className="flex-none text-muted-text [&_svg]:size-5">{icon}</span>
            <span className="min-w-0 flex-1 break-words">{children}</span>
            {trailing}
        </>
    );
    const cls = "flex min-h-12 items-center gap-3.5 border-b border-hairline-soft py-2 text-base text-ink";
    return href ? (
        <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cn(cls, "hover:bg-surface-soft")}>
            {inner}
        </a>
    ) : (
        <div className={cls}>{inner}</div>
    );
};

/** Address, hours (expandable), rating, website, phone, price, accessibility — with stale labels (§3.4, §5.4). */
export const PracticalInfo: FC<{ place: PlaceDetails }> = ({ place }) => {
    const [hoursOpen, setHoursOpen] = useState(false);
    const today = (new Date().getDay() + 6) % 7; // weekday_text starts on Monday
    const hours = place.hours?.weekday_text ?? [];
    const fetched = place.freshness.google_fetched_at;
    const staleHours = fetched && Date.now() - new Date(fetched).getTime() > 30 * 60_000;
    const isViewpoint = place.category === "VIEWPOINT";
    const sunset = isViewpoint ? sunTimes(place).sunset : null;

    return (
        <section className="mt-6">
            <Overline>Practical info</Overline>
            <div className="mt-1">
                {hours.length ? (
                    <>
                        <button type="button" className="w-full text-left" aria-expanded={hoursOpen} onClick={() => setHoursOpen((o) => !o)}>
                            <Row icon={<Clock />} trailing={hoursOpen ? <ChevronUp className="size-[18px] text-muted-text" /> : <ChevronDown className="size-[18px] text-muted-text" />}>
                                <OpenStatus state={place.open_state} />
                            </Row>
                        </button>
                        {hoursOpen && (
                            <div className="pb-2.5 pl-[34px] pt-1 text-sm leading-[1.9] text-body tabular-nums">
                                {hours.map((line, i) => {
                                    const [day, ...rest] = line.split(": ");
                                    return (
                                        <div key={line} className={cn("flex max-w-[280px] justify-between gap-4", i === today && "font-semibold text-ink")}>
                                            <span>{day}</span>
                                            <span className="text-right">{rest.join(": ")}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </>
                ) : (
                    <Row icon={<Clock />}>
                        <span className="text-muted-text">Opening hours not available</span>
                    </Row>
                )}
                {sunset && (
                    <Row icon={<Sunset />}>
                        Best at sunset · <span className="tabular-nums">{formatLocalTime(sunset.toISOString(), place.utc_offset_minutes)}</span>
                    </Row>
                )}
                {place.address && <Row icon={<MapPin />}>{place.address}</Row>}
                {place.rating != null && (
                    <Row icon={<Star />}>
                        <span className="tabular-nums">
                            {place.rating.toFixed(1)}
                            {place.rating_count != null && ` · ${place.rating_count.toLocaleString()} reviews`}
                            {place.price_level && PRICE[place.price_level] && ` · ${PRICE[place.price_level]}`}
                        </span>
                    </Row>
                )}
                {place.website && (
                    <Row icon={<Globe />} href={place.website} trailing={<ExternalLink className="size-4 text-muted-text" />}>
                        <span className="text-primary">{place.website_domain ?? place.website}</span>
                    </Row>
                )}
                {place.phone && (
                    <Row icon={<Phone />} href={`tel:${place.phone.replace(/\s/g, "")}`}>
                        <span className="tabular-nums">{place.phone}</span>
                    </Row>
                )}
                {place.wheelchair_accessible_entrance != null && (
                    <Row icon={<Accessibility />}>{place.wheelchair_accessible_entrance ? "Wheelchair-accessible entrance" : "No wheelchair-accessible entrance"}</Row>
                )}
                {place.business_status && place.business_status !== "OPERATIONAL" && (
                    <Row icon={<Clock />}>
                        <span className="font-medium text-error">{place.business_status === "CLOSED_PERMANENTLY" ? "Permanently closed" : "Temporarily closed"}</span>
                    </Row>
                )}
            </div>
            {fetched && (staleHours || place.offline) && (
                <div className="mt-2 flex items-center gap-1 text-[13px] font-medium text-warning">
                    <History className="size-3.5" /> {place.offline ? "Saved offline · " : ""}Hours updated {formatAgo(fetched)}
                </div>
            )}
            {place.freshness.failed_sources.length > 0 && (
                <div className="mt-2 text-[13px] text-muted-text">Some details couldn't be refreshed right now ({place.freshness.failed_sources.join(", ").toLowerCase()}).</div>
            )}
        </section>
    );
};

/** Wikidata key facts as a 2-column grid. */
export const KeyFacts: FC<{ place: PlaceDetails }> = ({ place }) => {
    const f = place.facts;
    if (!f) return null;
    const facts: [string, string][] = [];
    if (f.inception) facts.push(["Built", f.inception]);
    if (f.architects.length) facts.push([f.architects.length > 1 ? "Architects" : "Architect", f.architects.join(", ")]);
    if (f.is_unesco) facts.push(["Heritage", "UNESCO World Heritage"]);
    else if (f.heritage.length) facts.push(["Heritage", f.heritage[0]]);
    if (f.height_m) facts.push(["Height", `${Math.round(f.height_m)} m`]);
    if (!facts.length && f.instance_of.length) facts.push(["Type", f.instance_of.slice(0, 2).join(", ")]);
    if (!facts.length) return null;
    return (
        <section className="mt-6">
            <Overline>Key facts</Overline>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
                {facts.map(([k, v]) => (
                    <div key={k} className="rounded-[10px] bg-surface-soft px-3 py-2.5">
                        <div className="overline text-[11px] text-muted-text">{k}</div>
                        <div className="mt-0.5 text-base font-medium leading-snug text-ink">{v}</div>
                    </div>
                ))}
            </div>
        </section>
    );
};
