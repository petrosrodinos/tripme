import { useState, type FC } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Contact, Download, Repeat, Search, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCustomers } from "@/features/agency-workspace/hooks/use-workspace";
import { exportCustomers } from "@/features/agency-workspace/services/workspace.services";
import type { CustomerRow } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { toast } from "@/hooks/use-toast";
import { Routes } from "@/routes/routes";
import { cn } from "@/lib/utils";
import { CustomerDialog } from "../components/customer-dialog";
import { PageTitle } from "../components/page-title";
import { TripStatusPill } from "../components/trip-status-pill";
import { useConsoleAgencyId } from "../layout/console-context";

const ALL = "__all";

/** The agency's customers (CRM): everyone it invited to a trip, plus those added by hand. */
const CustomersPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const navigate = useNavigate();
    const [q, setQ] = useState("");
    const [tag, setTag] = useState(ALL);
    const [repeat, setRepeat] = useState(false);
    const [page, setPage] = useState(1);
    const [addOpen, setAddOpen] = useState(false);
    const [exporting, setExporting] = useState(false);
    const search = useDebouncedValue(q.trim(), 300);
    const customers = useCustomers(agencyId, { q: search, tag: tag === ALL ? undefined : tag, repeat, page });
    usePageMetadata({ title: "Customers" });

    const download = async () => {
        setExporting(true);
        try {
            const csv = await exportCustomers(agencyId);
            const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) {
            toast({ title: "Couldn't export", description: (e as Error).message, variant: "error" });
        } finally {
            setExporting(false);
        }
    };

    const data = customers.data;
    const filtered = !!search || tag !== ALL || repeat;

    return (
        <>
            <PageTitle
                title="Customers"
                subtitle="Everyone you invited to a trip is added here on their own. Tag them, keep notes, invite them to the next trip."
                actions={
                    <>
                        <Button variant="secondary" onClick={() => void download()} loading={exporting}>
                            <Download /> Export CSV
                        </Button>
                        <Button onClick={() => setAddOpen(true)}>
                            <UserPlus /> Add customer
                        </Button>
                    </>
                }
            />

            <div className="mb-4 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-text" />
                    <Input
                        value={q}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setPage(1);
                        }}
                        placeholder="Search name, email, phone or notes"
                        className="pl-9"
                        aria-label="Search customers"
                    />
                </div>
                <Select
                    value={tag}
                    onValueChange={(v) => {
                        setTag(v);
                        setPage(1);
                    }}
                >
                    <SelectTrigger className="h-11 w-[160px]" aria-label="Filter by tag">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value={ALL}>All tags</SelectItem>
                        {(data?.tags ?? []).map((t) => (
                            <SelectItem key={t} value={t}>
                                {t}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Button
                    variant={repeat ? "default" : "secondary"}
                    aria-pressed={repeat}
                    onClick={() => {
                        setRepeat((r) => !r);
                        setPage(1);
                    }}
                >
                    <Repeat /> Came back
                </Button>
            </div>

            {customers.isPending ? (
                <Skeleton className="h-64 w-full rounded-lg" />
            ) : customers.isError ? (
                <EmptyState icon={Contact} title="Couldn't load the customers" description={customers.error.message} action={<Button onClick={() => void customers.refetch()}>Retry</Button>} />
            ) : !data!.data.length ? (
                <EmptyState
                    icon={Contact}
                    title={filtered ? "No one matches" : "No customers yet"}
                    description={filtered ? "Try another search or filter." : "Invite travellers to a trip and they show up here — or add one by hand."}
                />
            ) : (
                <>
                    {/* Phones: cards */}
                    <ul className="flex flex-col divide-y divide-hairline rounded-lg border border-hairline md:hidden">
                        {data!.data.map((c) => (
                            <li key={c.id}>
                                <Link to={Routes.console.customer(c.id)} className="flex flex-col gap-0.5 p-3 hover:bg-surface-soft">
                                    <span className="font-semibold">{c.name ?? c.email ?? c.phone}</span>
                                    <span className="truncate text-[13px] text-muted-text">{[c.email, c.phone].filter(Boolean).join(" · ")}</span>
                                    <span className="text-[13px] text-muted-text">
                                        {tripsLabel(c)}
                                        {c.last_trip ? ` · last: ${c.last_trip.name}` : ""}
                                    </span>
                                    <Tags tags={c.tags} />
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {/* Desktop: table */}
                    <div className="hidden overflow-x-auto rounded-lg border border-hairline md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Contact</TableHead>
                                    <TableHead>Trips</TableHead>
                                    <TableHead>Last trip</TableHead>
                                    <TableHead>Tags</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {data!.data.map((c) => (
                                    <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(Routes.console.customer(c.id))}>
                                        <TableCell className="font-medium">
                                            <Link to={Routes.console.customer(c.id)} className="hover:underline" onClick={(e) => e.stopPropagation()}>
                                                {c.name ?? "—"}
                                            </Link>
                                            {!c.has_account && <span className="block text-[12px] text-muted-text">No TripMe account yet</span>}
                                        </TableCell>
                                        <TableCell className="text-muted-text">
                                            <span className="block">{c.email}</span>
                                            <span className="block">{c.phone}</span>
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap">{tripsLabel(c)}</TableCell>
                                        <TableCell>
                                            {c.last_trip ? (
                                                <span className="flex items-center gap-2">
                                                    <span className="truncate">{c.last_trip.name}</span> <TripStatusPill status={c.last_trip.status} />
                                                </span>
                                            ) : (
                                                <span className="text-muted-text">—</span>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Tags tags={c.tags} />
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[13px] text-muted-text">
                        <span>
                            {data!.pagination.total} customer{data!.pagination.total === 1 ? "" : "s"}
                        </span>
                        {data!.pagination.total_pages > 1 && (
                            <span className="flex items-center gap-2">
                                <Button size="sm" variant="secondary" disabled={!data!.pagination.has_prev} onClick={() => setPage((p) => p - 1)}>
                                    Previous
                                </Button>
                                {page} / {data!.pagination.total_pages}
                                <Button size="sm" variant="secondary" disabled={!data!.pagination.has_next} onClick={() => setPage((p) => p + 1)}>
                                    Next
                                </Button>
                            </span>
                        )}
                    </div>
                </>
            )}

            <CustomerDialog open={addOpen} onOpenChange={setAddOpen} agencyId={agencyId} onSaved={(c) => navigate(Routes.console.customer(c.id))} />
        </>
    );
};

const tripsLabel = (c: CustomerRow) => `${c.trip_count} trip${c.trip_count === 1 ? "" : "s"}${c.invited_count ? ` · ${c.invited_count} invited` : ""}`;

export const Tags: FC<{ tags: string[]; className?: string }> = ({ tags, className }) =>
    tags.length ? (
        <span className={cn("flex flex-wrap gap-1", className)}>
            {tags.map((t) => (
                <span key={t} className="rounded-full bg-surface-card px-2 py-0.5 text-[12px] font-medium">
                    {t}
                </span>
            ))}
        </span>
    ) : null;

export default CustomersPage;
