import { useEffect, useRef, useState, type FC } from "react";
import { Check, Clock, ExternalLink, MapPin, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePartnerRequest } from "@/features/my-trips/hooks/use-my-trips";
import type { MyTrip, MyTripPartner } from "@/features/my-trips/interfaces/my-trips.interfaces";
import { PARTNER_BOOKING_ENABLED } from "@/config/features";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";
import { partnerCategoryLabel } from "@/pages/agency/utils/labels";

/** The agency's partner extras for the trip, with "Book / Add to my trip" (spec §12.11). */
export const ExtrasList: FC<{ trip: MyTrip; focusId?: string | null }> = ({ trip, focusId }) => {
    const request = usePartnerRequest(trip.id);
    const online = useOnline();
    const [booking, setBooking] = useState<MyTripPartner | null>(null);
    const [note, setNote] = useState("");
    const refs = useRef(new Map<string, HTMLLIElement>());
    const canBook = PARTNER_BOOKING_ENABLED && (!trip.staff_role || trip.groups.length > 0);

    useEffect(() => {
        if (!focusId) return;
        refs.current.get(focusId)?.scrollIntoView({ block: "center", behavior: "smooth" });
    }, [focusId]);

    if (!trip.partners.length) return <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">No extras on this trip.</p>;

    return (
        <>
            <ul className="flex flex-col gap-3">
                {trip.partners.map((p) => {
                    const status = PARTNER_BOOKING_ENABLED ? p.my_request?.status : undefined;
                    const requested = status === "REQUESTED" || status === "CONFIRMED";
                    return (
                        <li
                            key={p.id}
                            ref={(el) => {
                                if (el) refs.current.set(p.id, el);
                            }}
                            className={cn("rounded-lg border p-3.5", p.id === focusId ? "border-primary ring-2 ring-primary/30" : "border-hairline")}
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-semibold">{p.name}</div>
                                    <div className="text-[13px] text-muted-text">
                                        {partnerCategoryLabel(p.category)}
                                        {p.price_text ? ` · ${p.price_text}` : ""}
                                    </div>
                                </div>
                                {status === "CONFIRMED" && (
                                    <span className="flex flex-none items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[12px] font-semibold text-success">
                                        <Check className="size-3" /> Booked
                                    </span>
                                )}
                                {status === "REQUESTED" && (
                                    <span className="flex flex-none items-center gap-1 rounded-full bg-surface-card px-2 py-0.5 text-[12px] font-semibold">
                                        <Clock className="size-3" /> Requested
                                    </span>
                                )}
                                {status === "DECLINED" && <span className="flex-none rounded-full bg-surface-card px-2 py-0.5 text-[12px] font-semibold text-muted-text">Not available</span>}
                                {!status && (
                                    <span className="flex flex-none items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-[12px] font-semibold text-primary">
                                        <Star className="size-3" /> Suggested by your guide
                                    </span>
                                )}
                            </div>
                            {p.description && <p className="mt-1.5 text-[14px]">{p.description}</p>}
                            {p.address && (
                                <div className="mt-1 flex items-center gap-1 text-[13px] text-muted-text">
                                    <MapPin className="size-3" /> {p.address}
                                </div>
                            )}
                            <div className="mt-3 flex flex-wrap gap-2">
                                {canBook &&
                                    (requested ? (
                                        status === "REQUESTED" && (
                                            <Button size="sm" variant="ghost" onClick={() => request.mutate({ partnerId: p.id, cancel: true })} disabled={!online || request.isPending}>
                                                <X /> Cancel request
                                            </Button>
                                        )
                                    ) : (
                                        <Button
                                            size="sm"
                                            onClick={() => {
                                                setNote("");
                                                setBooking(p);
                                            }}
                                            disabled={!online}
                                        >
                                            Book / Add to my trip
                                        </Button>
                                    ))}
                                {p.booking_url && (
                                    <Button size="sm" variant="secondary" asChild>
                                        <a href={p.booking_url} target="_blank" rel="noreferrer">
                                            <ExternalLink /> Details
                                        </a>
                                    </Button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
            <Dialog open={PARTNER_BOOKING_ENABLED && !!booking} onOpenChange={(o) => !o && setBooking(null)}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>{booking?.name}</DialogTitle>
                        <DialogDescription>
                            {trip.branding.app_name ?? trip.branding.name} books it for you and confirms in the app{booking?.price_text ? ` (${booking.price_text})` : ""}.
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea
                        rows={3}
                        maxLength={500}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="How many people, which day, anything they should know (optional)"
                        aria-label="Note for the agency"
                    />
                    <DialogFooter className="gap-2">
                        <Button variant="secondary" onClick={() => setBooking(null)}>
                            Cancel
                        </Button>
                        <Button loading={request.isPending} onClick={() => booking && request.mutate({ partnerId: booking.id, note: note.trim() || undefined }, { onSuccess: () => setBooking(null) })}>
                            Send request
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
};
