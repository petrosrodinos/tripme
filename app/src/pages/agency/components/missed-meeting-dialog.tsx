import type { FC } from "react";
import { CheckCircle2, Mail, MapPin, MapPinOff, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MissingGuest, TripAlert } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { formatAgo, formatDistance } from "@/lib/format";
import { formatMeetTime } from "../utils/meet-time";

/** Who wasn't at the meeting point, and what staff need to find them: contact, whether they've turned up, last shared location. */
export const MissedMeetingDialog: FC<{ alert: TripAlert; open: boolean; onOpenChange: (open: boolean) => void }> = ({ alert: a, open, onOpenChange }) => {
    const missing = a.data.missing ?? [];
    const stillMissing = missing.filter((m) => !m.arrived_at).length;
    const point = a.data.meeting_point ?? a.data.meeting?.name;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Missed meeting point</DialogTitle>
                    <DialogDescription>
                        {point ? `${point}` : "Meeting point"}
                        {a.data.meet_at ? ` · ${formatMeetTime(a.data.meet_at)}` : ""}
                        {a.group ? ` · ${a.trip.name} / ${a.group.name}` : ""}
                        {` · ${stillMissing} of ${missing.length} still missing`}
                    </DialogDescription>
                </DialogHeader>
                <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                    {missing.map((m) => (
                        <GuestRow key={m.id} guest={m} />
                    ))}
                </ul>
                {a.data.meeting && (
                    <Button variant="secondary" asChild className="w-fit">
                        <a href={`https://www.google.com/maps/search/?api=1&query=${a.data.meeting.lat},${a.data.meeting.lng}`} target="_blank" rel="noreferrer">
                            <MapPin /> Meeting point on the map
                        </a>
                    </Button>
                )}
            </DialogContent>
        </Dialog>
    );
};

const GuestRow: FC<{ guest: MissingGuest }> = ({ guest: m }) => {
    const name = m.name ?? "Traveller";
    return (
        <li className="flex flex-col gap-2 p-3">
            <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{name}</span>
                {m.arrived_at ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[12px] font-semibold text-success">
                        <CheckCircle2 className="size-3" /> Arrived {formatAgo(m.arrived_at)}
                    </span>
                ) : m.in_group === false ? (
                    <span className="rounded-full bg-surface-card px-2 py-0.5 text-[12px] font-semibold text-muted-text">Left the group</span>
                ) : null}
            </div>
            <div className="flex flex-col gap-0.5 text-[13px] text-muted-text">
                {m.phone && <span>{m.phone}</span>}
                {m.email && <span className="truncate">{m.email}</span>}
                {m.last_seen ? (
                    <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3" /> Last seen {formatAgo(m.last_seen.at)}
                        {m.distance_m != null ? ` · ${formatDistance(m.distance_m)} from the meeting point` : ""}
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1">
                        <MapPinOff className="size-3" /> {m.sharing ? "No recent location" : "Not sharing their location"}
                    </span>
                )}
            </div>
            <div className="flex flex-wrap gap-2">
                {m.phone && (
                    <Button size="sm" variant="secondary" asChild>
                        <a href={`tel:${m.phone}`}>
                            <Phone /> Call {name.split(" ")[0]}
                        </a>
                    </Button>
                )}
                {m.email && (
                    <Button size="sm" variant="secondary" asChild>
                        <a href={`mailto:${m.email}`}>
                            <Mail /> Email
                        </a>
                    </Button>
                )}
                {m.last_seen && (
                    <Button size="sm" variant="secondary" asChild>
                        <a href={`https://www.google.com/maps/search/?api=1&query=${m.last_seen.lat},${m.last_seen.lng}`} target="_blank" rel="noreferrer">
                            <MapPin /> Last seen
                        </a>
                    </Button>
                )}
            </div>
        </li>
    );
};
