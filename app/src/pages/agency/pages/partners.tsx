import { useState, type FC } from "react";
import { Check, ExternalLink, Pencil, Plus, Store, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useDeletePartner, usePartnerRequests, usePartners, useUpdatePartnerRequest } from "@/features/agency-workspace/hooks/use-workspace";
import type { Partner } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { PARTNER_BOOKING_ENABLED } from "@/config/features";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { formatAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PageTitle } from "../components/page-title";
import { PartnerDialog } from "../components/partner-dialog";
import { partnerCategoryLabel, requestStatusLabel } from "../utils/labels";
import { useConsoleAgencyId } from "../layout/console-context";

/** Paid extras (spec §12.11): partner places on the travellers' map, and their booking requests. */
const PartnersPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const partners = usePartners(agencyId);
    const requests = usePartnerRequests(agencyId, PARTNER_BOOKING_ENABLED);
    const updateRequest = useUpdatePartnerRequest(agencyId);
    const remove = useDeletePartner(agencyId);
    const [editing, setEditing] = useState<{ open: boolean; partner: Partner | null }>({ open: false, partner: null });
    const [confirm, setConfirm] = useState<Partner | null>(null);
    usePageMetadata({ title: "Partners & extras" });

    const waiting = (requests.data ?? []).filter((r) => r.status === "REQUESTED");
    const done = (requests.data ?? []).filter((r) => r.status !== "REQUESTED");

    return (
        <>
            <PageTitle
                title="Partners & extras"
                subtitle={
                    PARTNER_BOOKING_ENABLED
                        ? "Restaurants, tastings and excursions you work with, pinned on your travellers' map. They tap “Book / Add to my trip”, you confirm."
                        : "Restaurants, tastings and excursions you work with, pinned on your travellers' map."
                }
                actions={
                    <Button onClick={() => setEditing({ open: true, partner: null })}>
                        <Plus /> Add place
                    </Button>
                }
            />

            {PARTNER_BOOKING_ENABLED && (
                <section aria-label="Booking requests" className="mb-10">
                    <Overline className="mb-3">Booking requests{waiting.length ? ` · ${waiting.length} waiting` : ""}</Overline>
                    {requests.isPending ? (
                        <Skeleton className="h-24 rounded-lg" />
                    ) : !requests.data?.length ? (
                        <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">
                            No requests yet. Travellers' requests show up here and as a notification to owners.
                        </p>
                    ) : (
                        <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline">
                            {[...waiting, ...done].map((r) => (
                                <li key={r.id} className="flex flex-wrap items-center gap-3 p-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="font-semibold">
                                            {r.partner.name} <span className="font-normal text-muted-text">· {r.trip.name}</span>
                                        </div>
                                        <div className="text-[13px] text-muted-text">
                                            {r.traveller.name} · {r.traveller.phone ?? r.traveller.email} · {formatAgo(r.created_at)}
                                        </div>
                                        {r.note && <div className="mt-0.5 text-[14px]">“{r.note}”</div>}
                                    </div>
                                    {r.status === "REQUESTED" ? (
                                        <span className="flex gap-2">
                                            <Button size="sm" onClick={() => updateRequest.mutate({ id: r.id, status: "CONFIRMED" })} disabled={updateRequest.isPending}>
                                                <Check /> Confirm
                                            </Button>
                                            <Button size="sm" variant="secondary" onClick={() => updateRequest.mutate({ id: r.id, status: "DECLINED" })} disabled={updateRequest.isPending}>
                                                <X /> Decline
                                            </Button>
                                        </span>
                                    ) : (
                                        <span
                                            className={cn(
                                                "rounded-full px-2.5 py-0.5 text-[13px] font-semibold",
                                                r.status === "CONFIRMED" ? "bg-success/15 text-success" : "bg-surface-card text-muted-text"
                                            )}
                                        >
                                            {requestStatusLabel(r.status)}
                                        </span>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            <section aria-label="Partner places">
                <Overline className="mb-3">Places</Overline>
                {partners.isPending ? (
                    <Skeleton className="h-40 rounded-lg" />
                ) : partners.isError ? (
                    <EmptyState icon={Store} title="Couldn't load the places" description={partners.error.message} action={<Button onClick={() => void partners.refetch()}>Retry</Button>} />
                ) : !partners.data.length ? (
                    <EmptyState
                        icon={Store}
                        title="No partner places yet"
                        description="Add the restaurants, tastings and excursions you have deals with."
                        action={
                            <Button onClick={() => setEditing({ open: true, partner: null })}>
                                <Plus /> Add place
                            </Button>
                        }
                    />
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {partners.data.map((p) => (
                            <li key={p.id} className={cn("flex flex-col gap-1 rounded-lg border border-hairline p-4", !p.active && "opacity-60")}>
                                <div className="flex items-start gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate font-semibold">{p.name}</div>
                                        <div className="text-[13px] text-muted-text">
                                            {partnerCategoryLabel(p.category)}
                                            {p.price_text ? ` · ${p.price_text}` : ""}
                                            {!p.active ? " · hidden" : ""}
                                        </div>
                                    </div>
                                    <Button variant="ghost" size="icon-sm" aria-label={`Edit ${p.name}`} onClick={() => setEditing({ open: true, partner: p })}>
                                        <Pencil />
                                    </Button>
                                    <Button variant="ghost" size="icon-sm" aria-label={`Delete ${p.name}`} onClick={() => setConfirm(p)}>
                                        <Trash2 />
                                    </Button>
                                </div>
                                {p.description && <p className="line-clamp-3 text-[14px]">{p.description}</p>}
                                <div className="mt-auto flex flex-wrap items-center gap-x-3 pt-1 text-[13px] text-muted-text">
                                    {PARTNER_BOOKING_ENABLED && (
                                        <span>
                                            {p.request_count} request{p.request_count === 1 ? "" : "s"}
                                        </span>
                                    )}
                                    {p.booking_url && (
                                        <a href={p.booking_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-ink">
                                            Booking link <ExternalLink className="size-3" />
                                        </a>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <PartnerDialog agencyId={agencyId} open={editing.open} partner={editing.partner} onOpenChange={(open) => setEditing((s) => ({ ...s, open }))} />
            <ConfirmationDialog
                isOpen={!!confirm}
                onClose={() => setConfirm(null)}
                title={`Delete ${confirm?.name}?`}
                description="It disappears from travellers' maps, and its requests are deleted. To hide it for now, edit it and turn off “Visible to travellers”."
                confirmText="Delete"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => confirm && remove.mutate(confirm.id, { onSuccess: () => setConfirm(null) })}
            />
        </>
    );
};

export default PartnersPage;
