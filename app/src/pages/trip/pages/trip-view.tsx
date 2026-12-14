import { useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, ChevronRight, HeartPulse, Megaphone, Phone, RotateCw, ShieldCheck, Sparkles, Star, Store, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { ApiError } from "@/config/api/axios";
import { useMyTrip } from "@/features/my-trips/hooks/use-my-trips";
import { useApplyBranding } from "@/features/my-trips/hooks/use-apply-branding";
import { useOnline } from "@/hooks/use-online";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatAgo } from "@/lib/format";
import { Routes } from "@/routes/routes";
import { GroupsHeader } from "@/pages/groups/components/groups-header";
import { formatTripDates } from "@/pages/agency/utils/trip-dates";
import { AskGuide } from "../components/ask-guide";
import { DayPlan } from "../components/day-plan";
import { EmergencyCardDialog } from "../components/emergency-card-dialog";
import { ExtrasList } from "../components/extras-list";
import { HotelCard } from "../components/hotel-card";
import { SosCard } from "../components/sos-card";

type Section = "plan" | "ask" | "extras" | "safety";

/** A traveller's agency trip (spec §12.8–12.11), in the agency's branding; works offline from the cache. */
export default function TripViewPage() {
    const { tripId = "" } = useParams();
    const [params, setParams] = useSearchParams();
    const trip = useMyTrip(tripId);
    const online = useOnline();
    const partnerParam = params.get("partner");
    const [section, setSection] = useState<Section>(partnerParam ? "extras" : (params.get("tab") as Section) ?? "plan");
    const [cardOpen, setCardOpen] = useState(false);
    useSheetSnap("full");
    usePageMetadata({ title: trip.data?.name ?? "Trip" });
    useApplyBranding(trip.data?.branding);

    // A partner pin tapped on the map while this page is open.
    useEffect(() => {
        if (partnerParam) setSection("extras");
    }, [partnerParam]);
    const choose = (s: Section) => {
        setSection(s);
        const next = new URLSearchParams(params);
        next.delete("partner");
        if (s === "plan") next.delete("tab");
        else next.set("tab", s);
        setParams(next, { replace: true });
    };

    if (trip.isPending)
        return (
            <div className="flex flex-col gap-3 px-4 pt-4 md:px-6 md:pt-5">
                <Skeleton className="h-8 w-2/3" />
                <Skeleton className="h-10 w-full rounded-full" />
                <Skeleton className="h-40 w-full" />
            </div>
        );
    if (!trip.data) {
        if (trip.error instanceof ApiError && (trip.error.status === 404 || trip.error.status === 403)) return <Navigate to={Routes.groups.root} replace />;
        return (
            <EmptyState
                icon={online ? CalendarDays : WifiOff}
                title={online ? "Couldn't open the trip" : "You're offline"}
                description={online ? trip.error?.message : "Open the trip once while online and it stays on this phone."}
                action={
                    <Button variant="secondary" onClick={() => void trip.refetch()}>
                        <RotateCw /> Retry
                    </Button>
                }
            />
        );
    }

    const t = trip.data;
    const brand = t.branding.app_name ?? t.branding.name;
    const latest = t.announcements[0];
    const isTraveller = t.groups.length > 0;

    return (
        <>
            <GroupsHeader
                back={{ to: t.groups.length === 1 ? Routes.groups.detail(t.groups[0].id) : Routes.groups.root, label: "Groups" }}
                title={
                    <span className="flex items-center gap-2.5">
                        {t.branding.logo_url && <img src={t.branding.logo_url} alt={brand} className="size-8 flex-none rounded-md object-contain" />}
                        <span className="truncate">{t.name}</span>
                    </span>
                }
                subtitle={`${brand} · ${formatTripDates(t.starts_on, t.ends_on)}${trip.isFetching ? "" : !online ? " · offline copy" : ""}`}
            />
            <div className="flex-none px-4 pb-3 md:px-6">
                <Segmented<Section>
                    label="Trip sections"
                    size="sm"
                    value={section}
                    onChange={choose}
                    options={[
                        { value: "plan", label: "Plan", icon: <CalendarDays className="size-4" /> },
                        { value: "ask", label: "Ask", icon: <Sparkles className="size-4" /> },
                        { value: "extras", label: "Extras", icon: <Store className="size-4" /> },
                        { value: "safety", label: "Safety", icon: <ShieldCheck className="size-4" /> },
                    ]}
                />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 md:px-6">
                {section === "plan" && (
                    <div className="flex flex-col gap-5">
                        {t.open_sos && <SosCard trip={t} />}
                        {t.description && <p className="whitespace-pre-wrap text-[15px] text-muted-text">{t.description}</p>}
                        {latest && (
                            <section aria-label="Announcements" className="rounded-lg bg-primary-soft p-3.5">
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-primary">
                                    <Megaphone className="size-4" /> {latest.author ?? brand} · {formatAgo(latest.created_at)}
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-[15px]">{latest.body}</p>
                                {t.announcements.length > 1 && (
                                    <details className="mt-2">
                                        <summary className="cursor-pointer text-[13px] font-medium text-muted-text">Earlier announcements ({t.announcements.length - 1})</summary>
                                        <ul className="mt-2 flex flex-col gap-2">
                                            {t.announcements.slice(1).map((a) => (
                                                <li key={a.id} className="text-[14px]">
                                                    <span className="text-muted-text">{formatAgo(a.created_at)} · </span>
                                                    {a.body}
                                                </li>
                                            ))}
                                        </ul>
                                    </details>
                                )}
                            </section>
                        )}
                        {t.hotel && <HotelCard hotel={t.hotel} />}
                        <section aria-label="Itinerary">
                            <Overline className="mb-2">
                                <CalendarDays /> Itinerary
                            </Overline>
                            <DayPlan trip={t} />
                        </section>
                        {t.guides.length > 0 && (
                            <section aria-label="Guides">
                                <Overline className="mb-2">Your guide{t.guides.length > 1 ? "s" : ""}</Overline>
                                <ul className="flex flex-col gap-2">
                                    {t.guides.map((g) => (
                                        <li key={`${g.id}-${g.group_name}`} className="flex items-center gap-3 rounded-lg border border-hairline p-3">
                                            <div className="min-w-0 flex-1">
                                                <div className="font-semibold">{g.name}</div>
                                                <div className="text-[13px] text-muted-text">
                                                    {g.job_title ?? "Guide"} · {g.group_name}
                                                </div>
                                                {g.languages && <div className="text-[13px] text-muted-text">Speaks {g.languages}</div>}
                                            </div>
                                            {g.phone && (
                                                <Button size="sm" variant="secondary" asChild>
                                                    <a href={`tel:${g.phone}`}>
                                                        <Phone /> Call
                                                    </a>
                                                </Button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                        {t.recap_available && (
                            <Link to={Routes.trip.recap(t.id)} className="flex items-center gap-3 rounded-lg border border-hairline p-3.5 hover:bg-surface-soft">
                                <Star className="size-5 flex-none text-primary" />
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold">{t.status === "past" ? "Your trip recap" : "Your trip so far"}</span>
                                    <span className="block text-[13px] text-muted-text">The places you saved and your photos</span>
                                </span>
                                <ChevronRight className="size-5 text-muted-text" />
                            </Link>
                        )}
                    </div>
                )}

                {section === "ask" && <AskGuide trip={t} />}

                {section === "extras" && <ExtrasList trip={t} focusId={partnerParam} />}

                {section === "safety" && (
                    <div className="flex flex-col gap-4">
                        {isTraveller && t.status !== "past" && <SosCard trip={t} />}
                        {isTraveller && (
                            <button type="button" onClick={() => setCardOpen(true)} className="flex items-center gap-3 rounded-lg border border-hairline p-3.5 text-left hover:bg-surface-soft">
                                <HeartPulse className="size-5 flex-none text-error" />
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold">Emergency card</span>
                                    <span className="block text-[13px] text-muted-text">
                                        {t.has_emergency_card ? "Insurance, allergies, emergency contact — tap to update." : "Add your insurance, allergies and an emergency contact for your guide."}
                                    </span>
                                </span>
                                <ChevronRight className="size-5 text-muted-text" />
                            </button>
                        )}
                        {t.branding.support_phone && (
                            <a href={`tel:${t.branding.support_phone}`} className="flex items-center gap-3 rounded-lg border border-hairline p-3.5 hover:bg-surface-soft">
                                <Phone className="size-5 flex-none text-primary" />
                                <span className="min-w-0 flex-1">
                                    <span className="block font-semibold">Call {brand}</span>
                                    <span className="block text-[13px] text-muted-text">{t.branding.support_phone}</span>
                                </span>
                            </a>
                        )}
                        <p className="text-[13px] text-muted-text">In a life-threatening emergency anywhere in the EU, call 112.</p>
                    </div>
                )}
            </div>
            <EmergencyCardDialog open={cardOpen} onOpenChange={setCardOpen} />
        </>
    );
}
