import { useState, type FC } from "react";
import { ListChecks, RotateCcw } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useJobs, useRetryJob } from "@/features/admin/hooks/use-admin";
import type { JobStatus } from "@/features/admin/interfaces/admin.interfaces";
import { getJobStatusLabel, JobStatusFilterOptions } from "@/config/constants/dropdowns/admin/job-status-filter.options";
import { getJobTypeLabel, JobTypeFilterOptions } from "@/config/constants/dropdowns/admin/job-type-form.options";
import { formatAgo } from "@/lib/format";
import { StatusPill, type StatusTone } from "../components/status-pill";
import { TableSkeleton } from "../components/table-skeleton";
import { ErrorPanel } from "../components/error-panel";

const STATUS_TONE: Record<JobStatus, StatusTone> = { PENDING: "neutral", RUNNING: "active", DONE: "good", FAILED: "critical" };

/** Background jobs with manual retry of failed ones (§3.16). */
const JobsPage: FC = () => {
    const [status, setStatus] = useState<JobStatus | "all">("FAILED");
    const [type, setType] = useState("all");
    const jobs = useJobs({ status: status === "all" ? undefined : status, type: type === "all" ? undefined : type });
    const retry = useRetryJob();

    const first = jobs.data?.pages[0]?.meta;
    const rows = jobs.data?.pages.flatMap((p) => p.data) ?? [];
    const counts = first?.counts ?? {};
    const allCount = Object.values(counts).reduce((s, n) => s + (n ?? 0), 0);
    const typeOptions = [...JobTypeFilterOptions, ...(first?.types ?? []).filter((t) => !JobTypeFilterOptions.some((o) => o.id === t)).map((t) => ({ id: t, label: t }))];

    return (
        <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
                <Segmented<JobStatus | "all">
                    label="Job status"
                    className="w-full sm:w-auto"
                    value={status}
                    onChange={setStatus}
                    options={JobStatusFilterOptions.map((o) => ({ value: o.id, label: first ? `${o.label} ${o.id === "all" ? allCount : (counts[o.id] ?? 0)}` : o.label }))}
                />
                <Select value={type} onValueChange={setType}>
                    <SelectTrigger aria-label="Job type" className="h-10 w-[220px] rounded-full border-hairline bg-canvas">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {typeOptions.map((o) => (
                            <SelectItem key={o.id} value={o.id}>
                                {o.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            {jobs.isPending ? (
                <TableSkeleton />
            ) : jobs.isError ? (
                <ErrorPanel message={jobs.error.message} onRetry={() => void jobs.refetch()} />
            ) : !rows.length ? (
                <EmptyState icon={ListChecks} title={status === "FAILED" ? "No failed jobs" : "No jobs"} description="Nothing matches these filters." />
            ) : (
                <>
                    <div className="overflow-x-auto rounded-lg border border-hairline">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Attempts</TableHead>
                                    <TableHead className="min-w-[260px]">Last error</TableHead>
                                    <TableHead>Created</TableHead>
                                    <TableHead>Updated</TableHead>
                                    <TableHead className="text-right">
                                        <span className="sr-only">Actions</span>
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.map((j) => (
                                    <TableRow key={j.id}>
                                        <TableCell className="whitespace-nowrap font-medium">{getJobTypeLabel(j.type)}</TableCell>
                                        <TableCell>
                                            <StatusPill tone={STATUS_TONE[j.status]} label={getJobStatusLabel(j.status)} />
                                        </TableCell>
                                        <TableCell className="text-right num">
                                            {j.attempts} / {j.max_attempts}
                                        </TableCell>
                                        <TableCell className="text-[13px] text-muted-text">
                                            {j.last_error ? (
                                                <span className="line-clamp-2 break-all" title={j.last_error}>
                                                    {j.last_error}
                                                </span>
                                            ) : (
                                                "—"
                                            )}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-muted-text">{formatAgo(j.created_at)}</TableCell>
                                        <TableCell className="whitespace-nowrap text-muted-text">{formatAgo(j.updated_at)}</TableCell>
                                        <TableCell className="text-right">
                                            {j.status === "FAILED" && (
                                                <Button variant="secondary" size="sm" onClick={() => retry.mutate(j.id)} loading={retry.isPending && retry.variables === j.id}>
                                                    <RotateCcw /> Retry
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-sm text-muted-text">
                        <span className="num">
                            {rows.length} of {first?.total ?? rows.length}
                        </span>
                        {jobs.hasNextPage && (
                            <Button variant="secondary" onClick={() => void jobs.fetchNextPage()} loading={jobs.isFetchingNextPage}>
                                Load more
                            </Button>
                        )}
                    </div>
                </>
            )}
        </>
    );
};

export default JobsPage;
