import { useState, type FC } from "react";
import { BedDouble, Bus, Clock, CloudSun, Coffee, Landmark, MapPin, MoreHorizontal, Pencil, Plus, Trash2, Users, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useDeleteItineraryItem, useItinerary } from "@/features/agency-workspace/hooks/use-workspace";
import type { TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import type { ItineraryItem, ItineraryKind } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { ItineraryDialog } from "../itinerary-dialog";
import { itineraryKindLabel } from "../../utils/labels";
import { formatTripDay, tripDays } from "../../utils/trip-dates";

const KIND_ICON: Record<ItineraryKind, typeof Landmark> = { STOP: Landmark, MEETING: Users, MEAL: Utensils, HOTEL: BedDouble, TRANSFER: Bus, FREE_TIME: Coffee };

/** Day-by-day itinerary (spec §12.8): every trip day, its entries in time order, add/edit/delete. */
export const ItineraryTab: FC<{ trip: TripDetail }> = ({ trip }) => {
    const items = useItinerary(trip.id);
    // Place search leans towards where this trip already goes.
    const located = (items.data ?? []).find((i) => i.lat != null && i.lng != null);
    const near = located ? { lat: located.lat!, lng: located.lng! } : null;
    const remove = useDeleteItineraryItem(trip.id);
    const [dialog, setDialog] = useState<{ open: boolean; item: ItineraryItem | null; day?: string }>({ open: false, item: null });
    const [confirm, setConfirm] = useState<{ item: ItineraryItem; notify: boolean } | null>(null);
    const groupName = (id: string | null) => trip.groups.find((g) => g.id === id)?.name;

    if (items.isPending) return <Skeleton className="h-64 rounded-lg" />;
    if (items.isError) return <p className="text-error">{items.error.message}</p>;

    const byDay = new Map<string, ItineraryItem[]>();
    for (const i of items.data) byDay.set(i.day, [...(byDay.get(i.day) ?? []), i]);

    return (
        <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p className="max-w-2xl text-[15px] text-muted-text">
                    Travellers see this in the app, offline too. Changes reach them as a notification (“Lunch moved to 13:30”). Mark outdoor visits so we can warn you about rain.
                </p>
                <Button onClick={() => setDialog({ open: true, item: null })}>
                    <Plus /> Add entry
                </Button>
            </div>
            <ol className="flex flex-col gap-6">
                {tripDays(trip.starts_on, trip.ends_on).map((day) => {
                    const list = byDay.get(day) ?? [];
                    return (
                        <li key={day}>
                            <div className="mb-2 flex items-center justify-between gap-2">
                                <h3 className="font-semibold">{formatTripDay(day, trip.starts_on)}</h3>
                                <Button variant="ghost" size="sm" onClick={() => setDialog({ open: true, item: null, day })} aria-label={`Add to ${formatTripDay(day, trip.starts_on)}`}>
                                    <Plus /> Add
                                </Button>
                            </div>
                            {list.length ? (
                                <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                                    {list.map((i) => {
                                        const Icon = KIND_ICON[i.kind];
                                        return (
                                            <li key={i.id} className="flex items-start gap-3 p-3">
                                                <span className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-surface-card">
                                                    <Icon className="size-4" />
                                                </span>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-baseline gap-x-2">
                                                        {i.start_time && (
                                                            <span className="font-semibold tabular-nums">
                                                                {i.start_time}
                                                                {i.end_time ? `–${i.end_time}` : ""}
                                                            </span>
                                                        )}
                                                        <span className="font-semibold">{i.title}</span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-3 text-[13px] text-muted-text">
                                                        <span>{itineraryKindLabel(i.kind)}</span>
                                                        {i.place_name && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <MapPin className="size-3" /> {i.place_name}
                                                            </span>
                                                        )}
                                                        {i.outdoor && (
                                                            <span className="inline-flex items-center gap-1">
                                                                <CloudSun className="size-3" /> Outdoors{i.lat == null || !i.start_time ? " (add location and time for rain alerts)" : ""}
                                                            </span>
                                                        )}
                                                        {i.group_id && <span>{groupName(i.group_id)} only</span>}
                                                    </div>
                                                    {i.notes && <p className="mt-1 whitespace-pre-wrap text-[14px]">{i.notes}</p>}
                                                </div>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${i.title}`}>
                                                            <MoreHorizontal />
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-56">
                                                        <DropdownMenuItem onSelect={() => setDialog({ open: true, item: i })}>
                                                            <Pencil /> Edit
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirm({ item: i, notify: true })}>
                                                            <Trash2 /> Cancel and tell travellers
                                                        </DropdownMenuItem>
                                                        <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setConfirm({ item: i, notify: false })}>
                                                            <Trash2 /> Delete quietly
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </li>
                                        );
                                    })}
                                </ul>
                            ) : (
                                <p className="flex items-center gap-2 rounded-lg border border-dashed border-hairline p-3 text-[14px] text-muted-text">
                                    <Clock className="size-4" /> Nothing planned yet.
                                </p>
                            )}
                        </li>
                    );
                })}
            </ol>
            {items.data.some((i) => i.day < trip.starts_on || i.day > trip.ends_on) && (
                <p className="mt-4 text-[13px] text-warning">Some entries fall outside the trip's dates (the dates changed). Edit them to move them into the trip.</p>
            )}
            <ItineraryDialog trip={trip} near={near} open={dialog.open} item={dialog.item} day={dialog.day} onOpenChange={(open) => setDialog((s) => ({ ...s, open }))} />
            <ConfirmationDialog
                isOpen={!!confirm}
                onClose={() => setConfirm(null)}
                title={`${confirm?.notify ? "Cancel" : "Delete"} ${confirm?.item.title}?`}
                description={confirm?.notify ? "Travellers get a notification that it's cancelled." : "It disappears from the itinerary without a notification."}
                confirmText={confirm?.notify ? "Cancel it" : "Delete"}
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => confirm && remove.mutate({ id: confirm.item.id, notify: confirm.notify }, { onSuccess: () => setConfirm(null) })}
            />
        </>
    );
};
