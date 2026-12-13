import { useState, type FC } from "react";
import { Phone, Siren } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSos } from "@/features/my-trips/hooks/use-my-trips";
import type { MyTrip } from "@/features/my-trips/interfaces/my-trips.interfaces";
import { getLocationStoreState } from "@/stores/location";
import { formatAgo } from "@/lib/format";

/** Fresh position for the SOS: the tracked one if recent, else one quick fix (up to 8 s). */
const currentPosition = async (): Promise<{ lat: number; lng: number; accuracy: number } | null> => {
    const p = getLocationStoreState().position;
    if (p && Date.now() - p.timestamp < 120_000) return { lat: p.lat, lng: p.lng, accuracy: p.accuracy };
    if (!("geolocation" in navigator)) return p ? { lat: p.lat, lng: p.lng, accuracy: p.accuracy } : null;
    return new Promise((resolve) =>
        navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }),
            () => resolve(p ? { lat: p.lat, lng: p.lng, accuracy: p.accuracy } : null),
            { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
        ),
    );
};

/** SOS (spec §12.10): alerts the group's guides and the agency with where the traveller is. */
export const SosCard: FC<{ trip: MyTrip }> = ({ trip }) => {
    const sos = useSos(trip.id);
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [locating, setLocating] = useState(false);
    const guide = trip.guides.find((g) => g.phone);
    const agencyPhone = trip.branding.support_phone;

    const send = async () => {
        setLocating(true);
        const pos = await currentPosition();
        setLocating(false);
        sos.mutate({ input: { ...(pos ?? {}), accuracy: pos?.accuracy ? Math.min(100_000, Math.round(pos.accuracy)) : undefined, message: message.trim() || null } }, { onSuccess: () => setOpen(false) });
    };

    return (
        <div className="rounded-lg border border-error/30 bg-error/5 p-3.5">
            {trip.open_sos ? (
                <>
                    <div className="flex items-center gap-2 font-semibold text-error">
                        <Siren className="size-5" /> SOS sent {formatAgo(trip.open_sos.created_at)}
                    </div>
                    <p className="mt-1 text-[14px]">Your guide and {trip.branding.app_name ?? trip.branding.name} have been alerted with your location. If you're in danger, call 112.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="destructive" asChild>
                            <a href="tel:112">
                                <Phone /> Call 112
                            </a>
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => sos.mutate({ cancel: true })} loading={sos.isPending}>
                            I'm OK now
                        </Button>
                    </div>
                </>
            ) : (
                <>
                    <div className="flex items-center gap-2 font-semibold">
                        <Siren className="size-5 text-error" /> Need help?
                    </div>
                    <p className="mt-1 text-[14px] text-muted-text">SOS alerts your guide and the agency with where you are.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant="destructive" onClick={() => setOpen(true)}>
                            <Siren /> SOS
                        </Button>
                        {guide && (
                            <Button size="sm" variant="secondary" asChild>
                                <a href={`tel:${guide.phone}`}>
                                    <Phone /> Call {guide.name.split(" ")[0]}
                                </a>
                            </Button>
                        )}
                        {agencyPhone && (
                            <Button size="sm" variant="secondary" asChild>
                                <a href={`tel:${agencyPhone}`}>
                                    <Phone /> Agency
                                </a>
                            </Button>
                        )}
                    </div>
                </>
            )}
            <Dialog open={open} onOpenChange={setOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>Send an SOS?</DialogTitle>
                        <DialogDescription>Your guide and {trip.branding.app_name ?? trip.branding.name} get an alert with your location right away. In a life-threatening emergency, call 112 first.</DialogDescription>
                    </DialogHeader>
                    <Textarea rows={2} maxLength={300} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What happened? (optional)" aria-label="Message" />
                    <DialogFooter className="gap-2">
                        <Button variant="secondary" asChild>
                            <a href="tel:112">
                                <Phone /> Call 112
                            </a>
                        </Button>
                        <Button variant="destructive" onClick={() => void send()} loading={locating || sos.isPending}>
                            <Siren /> Send SOS
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};
