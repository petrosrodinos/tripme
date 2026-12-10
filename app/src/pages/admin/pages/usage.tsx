import { useState, type FC, type ReactNode } from "react";
import { BarChart3 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { useUsageStats } from "@/features/admin/hooks/use-admin";
import type { UsageDay } from "@/features/admin/interfaces/admin.interfaces";
import { UsageRangeFormOptions } from "@/config/constants/dropdowns/admin/usage-range-form.options";
import { getIntegrationLabel } from "@/config/constants/dropdowns/admin/integration-form.options";
import { formatDate } from "@/lib/format";
import { StatTile } from "../components/stat-tile";
import { TableSkeleton } from "../components/table-skeleton";
import { ErrorPanel } from "../components/error-panel";
import { formatBytes, formatMs, formatNumber, formatPercent } from "../utils/format";

const sum = (days: UsageDay[], pick: (d: UsageDay) => number) => days.reduce((s, d) => s + pick(d), 0);
/** Rate across days, weighted by each day's request count. */
const weighted = (days: UsageDay[], count: (d: UsageDay) => number, rate: (d: UsageDay) => number) => {
    const total = sum(days, count);
    return total ? sum(days, (d) => count(d) * rate(d)) / total : 0;
};
const day = (iso: string) => formatDate(`${iso}T00:00:00`, { day: "numeric", month: "short" });

const Section: FC<{ title: string; description?: string; children: ReactNode }> = ({ title, description, children }) => (
    <section className="mt-8">
        <h2 className="title-md">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-text">{description}</p>}
        <div className="mt-3 overflow-x-auto rounded-lg border border-hairline">{children}</div>
    </section>
);

/** Daily external calls, AI tokens, cache hit rates, Q&A and feature aggregates (§3.16). Aggregates only. */
const UsagePage: FC = () => {
    const [days, setDays] = useState("7");
    const usage = useUsageStats(Number(days));

    const header = (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-text">Aggregate counts only — no user content. Dates are UTC.</p>
            <Select value={days} onValueChange={setDays}>
                <SelectTrigger aria-label="Time range" className="h-10 w-[170px] rounded-full border-hairline bg-canvas">
                    <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                    {UsageRangeFormOptions.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                            {o.label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    );

    if (usage.isPending)
        return (
            <>
                {header}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <Skeleton key={i} className="h-[104px] rounded-lg" />
                    ))}
                </div>
                <div className="mt-8">
                    <TableSkeleton />
                </div>
            </>
        );
    if (usage.isError)
        return (
            <>
                {header}
                <ErrorPanel message={usage.error.message} onRetry={() => void usage.refetch()} />
            </>
        );

    const { daily, calls } = usage.data;
    if (!daily.length && !calls.length)
        return (
            <>
                {header}
                <EmptyState icon={BarChart3} title="No usage recorded" description="Nothing was counted in this period." />
            </>
        );

    const questions = sum(daily, (d) => d.qa.questions);
    const qaFailures = sum(daily, (d) => d.qa.failures);
    const packsBuilt = sum(daily, (d) => d.offline_packs.built);
    const plans = sum(daily, (d) => d.day_plans.success + d.day_plans.repaired + d.day_plans.failed + d.day_plans.too_few);
    const lookups = sum(daily, (d) => d.photo_lookups.high + d.photo_lookups.medium + d.photo_lookups.none + d.photo_lookups.error);
    const matched = sum(daily, (d) => d.photo_lookups.high + d.photo_lookups.medium);

    return (
        <>
            {header}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <StatTile label="AI tokens" value={formatNumber(sum(daily, (d) => d.ai_tokens))} hint={`${formatNumber(sum(daily, (d) => d.qa.tokens))} for Q&A`} />
                <StatTile
                    label="Questions asked"
                    value={formatNumber(questions)}
                    hint={questions ? `${formatPercent((qaFailures / questions) * 100)} failed · avg ${formatMs(sum(daily, (d) => d.qa.avg_latency_ms * d.qa.questions) / questions)}` : "No questions"}
                />
                <StatTile label="Web searches" value={formatNumber(sum(daily, (d) => d.qa.web_searches))} hint={questions ? `${(sum(daily, (d) => d.qa.web_searches) / questions).toFixed(1)} per question` : undefined} />
                <StatTile
                    label="Nearby requests"
                    value={formatNumber(sum(daily, (d) => d.nearby.requests))}
                    hint={`${formatPercent(weighted(daily, (d) => d.nearby.requests, (d) => d.nearby.cache_hit_rate))} cache hits`}
                />
                <StatTile label="Summaries written" value={formatNumber(sum(daily, (d) => d.summaries.generated))} hint={`${formatNumber(sum(daily, (d) => d.summaries.cache_hits))} served from cache`} />
                <StatTile label="Day plans" value={formatNumber(plans)} hint={`${formatNumber(sum(daily, (d) => d.day_plans.failed))} failed · ${formatNumber(sum(daily, (d) => d.day_plans.repaired))} repaired`} />
                <StatTile label="Photo lookups" value={formatNumber(lookups)} hint={lookups ? `${formatPercent((matched / lookups) * 100)} matched` : "No lookups"} />
                <StatTile
                    label="Offline packs built"
                    value={formatNumber(packsBuilt)}
                    hint={`${formatNumber(sum(daily, (d) => d.offline_packs.failed))} failed${packsBuilt ? ` · avg ${formatBytes(sum(daily, (d) => d.offline_packs.avg_bytes * d.offline_packs.built) / packsBuilt)}` : ""}`}
                />
            </div>

            <Section title="Ask about a place" description="Questions, web searches, tokens, failure rate and average answer latency per day.">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead className="text-right">Questions</TableHead>
                            <TableHead className="text-right">Web searches</TableHead>
                            <TableHead className="text-right">Tokens</TableHead>
                            <TableHead className="text-right">Failure rate</TableHead>
                            <TableHead className="text-right">Avg latency</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {daily.map((d) => (
                            <TableRow key={d.date}>
                                <TableCell className="whitespace-nowrap font-medium">{day(d.date)}</TableCell>
                                <TableCell className="text-right num">{formatNumber(d.qa.questions)}</TableCell>
                                <TableCell className="text-right num">{formatNumber(d.qa.web_searches)}</TableCell>
                                <TableCell className="text-right num">{formatNumber(d.qa.tokens)}</TableCell>
                                <TableCell className="text-right num">{d.qa.questions ? formatPercent(d.qa.failure_rate) : "—"}</TableCell>
                                <TableCell className="text-right num">{formatMs(d.qa.avg_latency_ms)}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Section>

            <Section title="Feature usage" description="Summaries, nearby, day plans, photo lookups, weather and offline packs per day.">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Date</TableHead>
                            <TableHead className="text-right">Summaries (new / cached / no sources / failed)</TableHead>
                            <TableHead className="text-right">Nearby (hit %)</TableHead>
                            <TableHead className="text-right">Day plans (ok / repaired / failed)</TableHead>
                            <TableHead className="text-right">Photo lookups (high / medium / none / error)</TableHead>
                            <TableHead className="text-right">Weather (hit %)</TableHead>
                            <TableHead className="text-right">Packs (built / failed · avg)</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {daily.map((d) => (
                            <TableRow key={d.date}>
                                <TableCell className="whitespace-nowrap font-medium">{day(d.date)}</TableCell>
                                <TableCell className="whitespace-nowrap text-right num">
                                    {d.summaries.generated} / {d.summaries.cache_hits} / {d.summaries.no_sources} / {d.summaries.failed}
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right num">
                                    {formatNumber(d.nearby.requests)} ({d.nearby.requests ? formatPercent(d.nearby.cache_hit_rate) : "—"})
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right num">
                                    {d.day_plans.success} / {d.day_plans.repaired} / {d.day_plans.failed}
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right num">
                                    {d.photo_lookups.high} / {d.photo_lookups.medium} / {d.photo_lookups.none} / {d.photo_lookups.error}
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right num">
                                    {formatNumber(d.weather.requests)} ({d.weather.requests ? formatPercent(d.weather.cache_hit_rate) : "—"})
                                </TableCell>
                                <TableCell className="whitespace-nowrap text-right num">
                                    {d.offline_packs.built} / {d.offline_packs.failed}
                                    {d.offline_packs.built ? ` · ${formatBytes(d.offline_packs.avg_bytes)}` : ""}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Section>

            <Section title="External calls" description="Daily calls by API and SKU, with cache hit rate and latency.">
                {calls.length ? (
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Date</TableHead>
                                <TableHead>API</TableHead>
                                <TableHead>SKU</TableHead>
                                <TableHead className="text-right">Calls</TableHead>
                                <TableHead className="text-right">Errors</TableHead>
                                <TableHead className="text-right">Cache hits</TableHead>
                                <TableHead className="text-right">p95</TableHead>
                                <TableHead className="text-right">Avg</TableHead>
                                <TableHead className="text-right">Tokens</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {calls.map((c) => (
                                <TableRow key={`${c.date}-${c.integration}-${c.sku}`}>
                                    <TableCell className="whitespace-nowrap font-medium">{day(c.date)}</TableCell>
                                    <TableCell className="whitespace-nowrap">{getIntegrationLabel(c.integration)}</TableCell>
                                    <TableCell className="whitespace-nowrap font-mono text-xs text-muted-text">{c.sku || "—"}</TableCell>
                                    <TableCell className="text-right num">{formatNumber(c.calls)}</TableCell>
                                    <TableCell className="text-right num">{formatNumber(c.errors)}</TableCell>
                                    <TableCell className="whitespace-nowrap text-right num">
                                        {formatNumber(c.cache_hits)} ({formatPercent(c.cache_hit_rate)})
                                    </TableCell>
                                    <TableCell className="text-right num">{formatMs(c.p95_ms)}</TableCell>
                                    <TableCell className="text-right num">{formatMs(c.avg_ms)}</TableCell>
                                    <TableCell className="text-right num">{c.tokens ? formatNumber(c.tokens) : "—"}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                ) : (
                    <p className="px-4 py-6 text-sm text-muted-text">No external calls in this period.</p>
                )}
            </Section>
        </>
    );
};

export default UsagePage;
