import type { FC } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useIntegrationHealth } from "@/features/admin/hooks/use-admin";
import type { IntegrationStatus } from "@/features/admin/interfaces/admin.interfaces";
import { getIntegrationLabel } from "@/config/constants/dropdowns/admin/integration-form.options";
import { getIntegrationStatusDescription, getIntegrationStatusLabel } from "@/config/constants/dropdowns/admin/integration-status-form.options";
import { formatAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StatusPill, type StatusTone } from "../components/status-pill";
import { TableSkeleton } from "../components/table-skeleton";
import { ErrorPanel } from "../components/error-panel";
import { formatMs, formatNumber, formatPercent } from "../utils/format";

const STATUS_TONE: Record<IntegrationStatus, StatusTone> = { OK: "good", IDLE: "neutral", DEGRADED: "warning", DOWN: "critical", BUDGET_EXHAUSTED: "warning" };

/** Status, last success, error rate and p95 per integration (§3.16). Refreshes every 30 s. */
const IntegrationsPage: FC = () => {
    const health = useIntegrationHealth();
    if (health.isPending) return <TableSkeleton rows={8} />;
    if (health.isError) return <ErrorPanel message={health.error.message} onRetry={() => void health.refetch()} />;

    const rows = health.data;
    return (
        <>
            <p className="mb-4 text-sm text-muted-text">Today's numbers are in UTC; 7-day totals include today. Refreshes every 30 seconds.</p>
            <div className="overflow-x-auto rounded-lg border border-hairline">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Integration</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Calls today</TableHead>
                            <TableHead className="text-right">Error rate</TableHead>
                            <TableHead className="text-right">p95 today</TableHead>
                            <TableHead className="text-right">Calls 7 d</TableHead>
                            <TableHead className="text-right">Errors 7 d</TableHead>
                            <TableHead className="text-right">Budget</TableHead>
                            <TableHead>Last success</TableHead>
                            <TableHead className="min-w-[220px]">Last error</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((r) => (
                            <TableRow key={r.integration}>
                                <TableCell className="whitespace-nowrap font-medium">{getIntegrationLabel(r.integration)}</TableCell>
                                <TableCell>
                                    <StatusPill tone={STATUS_TONE[r.status] ?? "neutral"} label={getIntegrationStatusLabel(r.status)} title={getIntegrationStatusDescription(r.status)} />
                                </TableCell>
                                <TableCell className="text-right num">{formatNumber(r.calls_today)}</TableCell>
                                <TableCell className={cn("text-right num", r.error_rate_today > 20 && "font-semibold text-error")}>{r.calls_today ? formatPercent(r.error_rate_today) : "—"}</TableCell>
                                <TableCell className="text-right num">{formatMs(r.p95_ms_today)}</TableCell>
                                <TableCell className="text-right num">{formatNumber(r.calls_7d)}</TableCell>
                                <TableCell className="text-right num">{formatNumber(r.errors_7d)}</TableCell>
                                <TableCell className="text-right num">{r.budget ? `${formatNumber(r.calls_today)} / ${formatNumber(r.budget)}` : "—"}</TableCell>
                                <TableCell className="whitespace-nowrap text-muted-text">{r.last_success_at ? formatAgo(r.last_success_at) : "—"}</TableCell>
                                <TableCell className="text-[13px] text-muted-text">
                                    {r.last_error ? (
                                        <>
                                            <span className="line-clamp-2 break-all" title={r.last_error}>
                                                {r.last_error}
                                            </span>
                                            {r.last_error_at && <span className="text-xs">{formatAgo(r.last_error_at)}</span>}
                                        </>
                                    ) : (
                                        "—"
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </>
    );
};

export default IntegrationsPage;
