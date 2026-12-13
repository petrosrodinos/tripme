import { useState, type FC } from "react";
import { BedDouble, Maximize2, Navigation, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ItineraryItem } from "@/features/agency-workspace/interfaces/workspace.interfaces";

/** Tonight's hotel, with its address in the local language big enough to show a taxi driver. Works offline. */
export const HotelCard: FC<{ hotel: ItineraryItem }> = ({ hotel: h }) => {
    const [show, setShow] = useState(false);
    const address = h.local_address ?? h.address;
    const maps = h.lat != null && h.lng != null ? `https://www.google.com/maps/dir/?api=1&destination=${h.lat},${h.lng}` : null;
    return (
        <div className="rounded-lg border border-hairline p-3.5">
            <div className="flex items-start gap-3">
                <BedDouble className="mt-0.5 size-5 flex-none text-primary" />
                <div className="min-w-0 flex-1">
                    <div className="text-[13px] text-muted-text">Your hotel</div>
                    <div className="font-semibold">{h.place_name ?? h.title}</div>
                    {h.address && <div className="text-[14px] text-muted-text">{h.address}</div>}
                    {h.local_address && <div className="text-[14px]">{h.local_address}</div>}
                </div>
            </div>
            <div className="mt-3 flex gap-2">
                {address && (
                    <Button size="sm" variant="secondary" className="flex-1" onClick={() => setShow(true)}>
                        <Maximize2 /> Show to driver
                    </Button>
                )}
                {maps && (
                    <Button size="sm" variant="secondary" className="flex-1" asChild>
                        <a href={maps} target="_blank" rel="noreferrer">
                            <Navigation /> Directions
                        </a>
                    </Button>
                )}
            </div>
            <Dialog open={show} onOpenChange={setShow}>
                <DialogContent className="flex h-dvh max-w-none flex-col justify-center gap-6 rounded-none border-0 p-8 sm:h-auto sm:max-w-xl sm:rounded-lg">
                    <DialogTitle className="text-[40px] font-bold leading-tight">{h.place_name ?? h.title}</DialogTitle>
                    <DialogDescription className="text-[32px] leading-snug text-ink">{address}</DialogDescription>
                    <Button variant="secondary" size="lg" onClick={() => setShow(false)}>
                        <X /> Close
                    </Button>
                </DialogContent>
            </Dialog>
        </div>
    );
};
