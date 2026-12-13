import type { FC } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowRight, BookOpen, Camera, CalendarDays, MapPin, RotateCw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { ApiError } from "@/config/api/axios";
import { useTripRecap } from "@/features/my-trips/hooks/use-my-trips";
import { useApplyBranding } from "@/features/my-trips/hooks/use-apply-branding";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatDate } from "@/lib/format";
import { readableOn } from "@/lib/brand";
import { Routes } from "@/routes/routes";
import { GroupsHeader } from "@/pages/groups/components/groups-header";
import { formatTripDates } from "@/pages/agency/utils/trip-dates";

/** The branded recap (spec §12.11): the traveller's places and photos from the trip, then the review request and the next-trip offer. */
const TripRecapPage: FC = () => {
    const { tripId = "" } = useParams();
    const recap = useTripRecap(tripId);
    useSheetSnap("full");
    usePageMetadata({ title: recap.data ? `${recap.data.trip.name} recap` : "Trip recap" });
    useApplyBranding(recap.data?.branding);

    if (recap.isPending)
        return (
            <div className="flex flex-col gap-3 px-4 pt-4 md:px-6 md:pt-5">
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    if (!recap.data) {
        if (recap.error instanceof ApiError && recap.error.status === 404) return <Navigate to={Routes.groups.root} replace />;
        return (
            <EmptyState
                icon={BookOpen}
                title="Couldn't load the recap"
                description={recap.error?.message}
                action={
                    <Button variant="secondary" onClick={() => void recap.refetch()}>
                        <RotateCw /> Retry
                    </Button>
                }
            />
        );
    }

    const r = recap.data;
    const brand = r.branding.app_name ?? r.branding.name;
    const color = r.branding.brand_color ?? "#a9583e";

    return (
        <>
            <GroupsHeader back={{ to: Routes.trip.detail(r.trip.id), label: "Trip" }} title={`${r.trip.name}`} subtitle={`${brand} · ${formatTripDates(r.trip.starts_on, r.trip.ends_on)}`} />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 md:px-6">
                <div className="overflow-hidden rounded-xl" style={{ background: color, color: readableOn(color) }}>
                    <div className="flex items-center gap-3 p-4">
                        {r.branding.logo_url && <img src={r.branding.logo_url} alt={brand} className="size-12 rounded-lg bg-white/90 object-contain p-1" />}
                        <div>
                            <div className="text-[13px] font-semibold uppercase tracking-wide opacity-80">Thanks for travelling with {brand}</div>
                            <div className="text-[22px] font-semibold leading-tight">{r.trip.name}</div>
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-px bg-black/10 text-center">
                        {[
                            { icon: CalendarDays, n: r.stats.days, label: r.stats.days === 1 ? "day" : "days" },
                            { icon: MapPin, n: r.stats.places, label: r.stats.places === 1 ? "place" : "places" },
                            { icon: Camera, n: r.stats.photos, label: r.stats.photos === 1 ? "photo" : "photos" },
                        ].map((s) => (
                            <div key={s.label} className="py-3" style={{ background: color }}>
                                <div className="text-[22px] font-semibold tabular-nums">{s.n}</div>
                                <div className="text-[12px] opacity-80">{s.label}</div>
                            </div>
                        ))}
                    </div>
                </div>

                {r.static_map && <img src={r.static_map} alt="Map of the places you visited" className="mt-4 w-full rounded-lg" loading="lazy" />}

                {r.places.length ? (
                    <ol className="mt-4 flex flex-col gap-3">
                        {r.places.map((p) => (
                            <li key={p.id} className="flex gap-3 rounded-lg border border-hairline p-3">
                                {p.photo_url ? <img src={p.photo_url} alt="" className="size-16 flex-none rounded-md object-cover" loading="lazy" /> : <div className="grid size-16 flex-none place-items-center rounded-md bg-surface-card"><MapPin className="size-5 text-muted-text" /></div>}
                                <div className="min-w-0 flex-1">
                                    <Link to={`?place=${p.id}`} className="font-semibold hover:underline">
                                        {p.name}
                                    </Link>
                                    <div className="text-[13px] text-muted-text">
                                        {[p.city, p.visited_at ? formatDate(new Date(p.visited_at), { weekday: "short", day: "numeric", month: "short" }) : null].filter(Boolean).join(" · ")}
                                    </div>
                                    {p.note && <p className="mt-1 line-clamp-3 text-[14px]">{p.note}</p>}
                                </div>
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className="mt-4 rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">
                        Places you mark as visited during the trip (and their photos) appear here. <Link to={Routes.saved.journal} className="font-medium text-primary hover:underline">Open your journal</Link>
                    </p>
                )}

                {r.review_url && (
                    <div className="mt-6 rounded-lg bg-surface-soft p-4 text-center">
                        <Star className="mx-auto size-6" style={{ color }} />
                        <div className="mt-1 font-semibold">How was your trip?</div>
                        <p className="text-[14px] text-muted-text">A short review helps {brand} a lot.</p>
                        <Button className="mt-3" asChild>
                            <a href={r.review_url} target="_blank" rel="noreferrer">
                                Leave a review
                            </a>
                        </Button>
                    </div>
                )}

                {r.next_trip && (
                    <div className="mt-4 rounded-lg border-2 p-4" style={{ borderColor: color }}>
                        <div className="text-[12px] font-semibold uppercase tracking-wide" style={{ color }}>
                            Your next trip with {brand}
                        </div>
                        <div className="mt-1 text-[18px] font-semibold">{r.next_trip.title}</div>
                        {r.next_trip.text && <p className="mt-1 whitespace-pre-wrap text-[15px]">{r.next_trip.text}</p>}
                        {r.next_trip.url && (
                            <Button className="mt-3" asChild>
                                <a href={r.next_trip.url} target="_blank" rel="noreferrer">
                                    Find out more <ArrowRight />
                                </a>
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </>
    );
};

export default TripRecapPage;
