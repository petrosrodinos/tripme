import { useState, type FC } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, CloudRain, MapPin, Phone, Repeat, Siren, UserX, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAlertAction } from "@/features/agency-workspace/hooks/use-workspace";
import type { TripAlert } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { formatAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { MissedMeetingDialog } from "./missed-meeting-dialog";

const KIND = {
    SOS: { icon: Siren, label: "SOS", tone: "bg-error text-white" },
    DRIFT: { icon: UserX, label: "Away from the group", tone: "bg-warning/15 text-warning" },
    MISSED_MEETING: { icon: Users, label: "Missed meeting point", tone: "bg-warning/15 text-warning" },
    WEATHER: { icon: CloudRain, label: "Weather", tone: "bg-primary-soft text-primary" },
} as const;

/** One alert with what to do about it: call, open the map, swap the plan, mark handled. */
export const AlertCard: FC<{ alert: TripAlert; showTrip?: boolean }> = ({ alert: a, showTrip = true }) => {
    const action = useAlertAction();
    const k = KIND[a.kind];
    const open = !a.resolved_at;
    const phone = a.traveller?.phone ?? (typeof a.data.phone === "string" ? a.data.phone : null);
    const busy = action.isPending;
    const [details, setDetails] = useState(false);

    return (
        <article className={cn("flex flex-col gap-3 rounded-lg border p-4", open && a.kind === "SOS" ? "border-error bg-error/5" : "border-hairline", !open && "opacity-70")}>
            <div className="flex items-start gap-3">
                <span className={cn("grid size-9 flex-none place-items-center rounded-full", k.tone)}>
                    <k.icon className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-muted-text">
                        <span className="font-semibold text-ink">{k.label}</span>
                        <span>· {formatAgo(a.created_at)}</span>
                        {showTrip && (
                            <Link to={Routes.console.trip(a.trip.id)} className="truncate hover:underline">
                                · {a.trip.name}
                                {a.group ? ` / ${a.group.name}` : ""}
                            </Link>
                        )}
                    </div>
                    <p className="mt-0.5 text-[15px]">{a.message}</p>
                    {a.kind === "MISSED_MEETING" && !!a.data.missing?.length && (
                        <p className="mt-1 text-[13px] text-muted-text">
                            Missing:{" "}
                            {a.data.missing.map((m, i) => (
                                <span key={m.id}>
                                    {i > 0 && ", "}
                                    <button type="button" onClick={() => setDetails(true)} className={cn("underline-offset-2 hover:underline focus-visible:underline", m.arrived_at && "line-through")}>
                                        {m.name ?? "Traveller"}
                                    </button>
                                </span>
                            ))}{" "}
                            <button type="button" onClick={() => setDetails(true)} className="font-semibold text-primary hover:underline">
                                Details
                            </button>
                        </p>
                    )}
                    {a.kind === "WEATHER" && a.data.applied && <p className="mt-1 text-[13px] text-success">Swapped — travellers were notified.</p>}
                    {!open && (
                        <p className="mt-1 text-[13px] text-muted-text">
                            Handled{a.resolved_by ? ` by ${a.resolved_by}` : ""} · {formatAgo(a.resolved_at!)}
                        </p>
                    )}
                </div>
            </div>
            {(open || a.lat != null) && (
                <div className="flex flex-wrap gap-2 sm:pl-12">
                    {open && a.kind === "WEATHER" && a.data.swap_with_id && (
                        <Button size="sm" onClick={() => action.mutate({ id: a.id, action: "apply" })} loading={busy && action.variables?.action === "apply"} disabled={busy}>
                            <Repeat /> Swap with {a.data.swap_title}
                        </Button>
                    )}
                    {phone && (
                        <Button size="sm" variant="secondary" asChild>
                            <a href={`tel:${phone}`}>
                                <Phone /> Call {a.traveller?.name.split(" ")[0] ?? ""}
                            </a>
                        </Button>
                    )}
                    {a.lat != null && a.lng != null && (
                        <Button size="sm" variant="secondary" asChild>
                            <a href={`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`} target="_blank" rel="noreferrer">
                                <MapPin /> Map
                            </a>
                        </Button>
                    )}
                    {a.group && a.kind !== "WEATHER" && (
                        <Button size="sm" variant="secondary" asChild>
                            <Link to={Routes.groups.detail(a.group.id)}>
                                <Users /> Live group
                            </Link>
                        </Button>
                    )}
                    {open && (
                        <Button size="sm" variant="ghost" onClick={() => action.mutate({ id: a.id, action: "resolve" })} loading={busy && action.variables?.action === "resolve"} disabled={busy}>
                            <CheckCircle2 /> {a.kind === "WEATHER" && a.data.swap_with_id ? "Keep the plan" : "Mark handled"}
                        </Button>
                    )}
                </div>
            )}
            {a.kind === "MISSED_MEETING" && <MissedMeetingDialog alert={a} open={details} onOpenChange={setDetails} />}
        </article>
    );
};
