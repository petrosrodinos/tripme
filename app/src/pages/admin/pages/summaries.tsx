import { useState, type FC } from "react";
import { RefreshCw, Search, Sparkles, Trash2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { PlaceThumb } from "@/components/places/place-thumb";
import { useDeleteSummary, useRegenerateSummary, useSummaries } from "@/features/admin/hooks/use-admin";
import type { AdminSummary, SummaryStatus } from "@/features/admin/interfaces/admin.interfaces";
import { getSummaryLengthLabel, getSummaryStatusLabel, SummaryStatusFilterOptions } from "@/config/constants/dropdowns/admin/summary-status-filter.options";
import { getLanguageLabel } from "@/config/constants/dropdowns/shared/language-form.options";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { formatAgo } from "@/lib/format";
import { StatusPill, type StatusTone } from "../components/status-pill";
import { TableSkeleton } from "../components/table-skeleton";
import { ErrorPanel } from "../components/error-panel";

const STATUS_TONE: Record<SummaryStatus, StatusTone> = { READY: "good", GENERATING: "active", FAILED: "critical", NO_SOURCES: "neutral", HIDDEN: "warning" };

/** Cached AI summaries: search by place, regenerate or delete (§3.16). Summaries are public place text. */
const SummariesPage: FC = () => {
    const [q, setQ] = useState("");
    const [status, setStatus] = useState<SummaryStatus | "all">("all");
    const debounced = useDebouncedValue(q.trim(), 300);
    const summaries = useSummaries({ q: debounced || undefined, status: status === "all" ? undefined : status });
    const regenerate = useRegenerateSummary();
    const remove = useDeleteSummary();
    const [deleting, setDeleting] = useState<AdminSummary | null>(null);

    const rows = summaries.data?.pages.flatMap((p) => p.data) ?? [];
    const total = summaries.data?.pages[0]?.meta.total ?? 0;

    return (
        <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-[320px]">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-text" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by place name" aria-label="Search summaries by place name" className="h-10 rounded-full pl-10" />
                </div>
                <Select value={status} onValueChange={(v) => setStatus(v as SummaryStatus | "all")}>
                    <SelectTrigger aria-label="Summary status" className="h-10 w-[170px] rounded-full border-hairline bg-canvas">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {SummaryStatusFilterOptions.map((o) => (
                            <SelectItem key={o.id} value={o.id}>
                                {o.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {summaries.isPending ? (
                <TableSkeleton />
            ) : summaries.isError ? (
                <ErrorPanel message={summaries.error.message} onRetry={() => void summaries.refetch()} />
            ) : !rows.length ? (
                <EmptyState icon={Sparkles} title="No summaries" description={debounced ? `No cached summaries for places matching “${debounced}”.` : "Nothing matches these filters."} />
            ) : (
                <>
                    <div className="overflow-x-auto rounded-lg border border-hairline">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="min-w-[280px]">Place</TableHead>
                                    <TableHead>Language</TableHead>
                                    <TableHead>Length</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Generated</TableHead>
                                    <TableHead>Model</TableHead>
                                    <TableHead className="text-right">
                                        <span className="sr-only">Actions</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((s) => {
                                    const action = { placeId: s.place_uuid, lang: s.language, length: s.length };
                                    const busy = regenerate.isPending && regenerate.variables?.placeId === s.place_uuid && regenerate.variables.lang === s.language && regenerate.variables.length === s.length;
                                    return (
                                        <TableRow key={s.id}>
                                            <TableCell>
                                                <div className="flex items-start gap-3">
                                                    <PlaceThumb category={s.place.primary_category} size={36} />
                                                    <div className="min-w-0">
                                                        <div className="font-medium text-ink">{s.place.name}</div>
                                                        <div className="text-xs text-muted-text">{getPlaceCategoryLabel(s.place.primary_category)}</div>
                                                        {s.content && <p className="mt-1 line-clamp-2 max-w-[520px] font-serif text-[13px] text-body">{s.content}</p>}
                                                        {s.error && <p className="mt-1 line-clamp-1 text-xs text-error">{s.error}</p>}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap">{getLanguageLabel(s.language)}</TableCell>
                                            <TableCell>{getSummaryLengthLabel(s.length)}</TableCell>
                                            <TableCell>
                                                <StatusPill tone={STATUS_TONE[s.status]} label={getSummaryStatusLabel(s.status)} />
                                            </TableCell>
                                            <TableCell className="whitespace-nowrap text-muted-text">{formatAgo(s.generated_at)}</TableCell>
                                            <TableCell className="whitespace-nowrap font-mono text-xs text-muted-text">{s.model ?? "—"}</TableCell>
                                            <TableCell>
                                                <div className="flex justify-end gap-1">
                                                    <Button variant="secondary" size="sm" onClick={() => regenerate.mutate(action)} loading={busy}>
                                                        {!busy && <RefreshCw />} Regenerate
                                                    </Button>
                                                    <Button variant="ghost" size="icon-sm" aria-label={`Delete summary for ${s.place.name}`} onClick={() => setDeleting(s)}>
                                                        <Trash2 className="text-muted-text" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-sm text-muted-text">
                        <span className="num">
                            {rows.length} of {total}
                        </span>
                        {summaries.hasNextPage && (
                            <Button variant="secondary" onClick={() => void summaries.fetchNextPage()} loading={summaries.isFetchingNextPage}>
                                Load more
                            </Button>
                        )}
                    </div>
                </>
            )}

            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title="Delete this summary?"
                description={deleting ? `The ${getSummaryLengthLabel(deleting.length).toLowerCase()} ${getLanguageLabel(deleting.language)} summary for ${deleting.place.name} is removed. A new one is written the next time someone opens the place.` : ""}
                confirmText="Delete"
                variant="destructive"
                isLoading={remove.isPending}
                onConfirm={() => deleting && remove.mutate({ placeId: deleting.place_uuid, lang: deleting.language, length: deleting.length }, { onSuccess: () => setDeleting(null) })}
            />
        </>
    );
};

export default SummariesPage;
