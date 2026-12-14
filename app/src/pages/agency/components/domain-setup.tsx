import type { FC } from "react";
import { CheckCircle2, CircleDashed, Copy, ExternalLink, Globe, Hourglass, RotateCw, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCheckDomain, useDomainSetup } from "@/features/agency-workspace/hooks/use-workspace";
import type { CustomDomainSetup, DnsRecord, DomainStatus } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { toast } from "@/hooks/use-toast";
import { formatAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS: Record<Exclude<DomainStatus, "none">, { label: string; className: string; icon: typeof Globe }> = {
    pending: { label: "Waiting for DNS", className: "bg-warning/15 text-warning", icon: Hourglass },
    connecting: { label: "Connecting", className: "bg-primary-soft text-primary-pressed", icon: CircleDashed },
    active: { label: "Live", className: "bg-success/12 text-success", icon: CheckCircle2 },
};

const PURPOSE: Record<DnsRecord["purpose"], string> = {
    routing: "Sends your domain to the app",
    ownership: "Proves the domain is yours",
    host: "Asked for by our web host",
};

const copy = (text: string) =>
    navigator.clipboard
        .writeText(text)
        .then(() => toast({ title: "Copied", duration: 1500 }))
        .catch(() => toast({ title: "Couldn't copy", description: "Select the text and copy it by hand.", variant: "error" }));

/** Has this record been seen in DNS yet? */
const found = (r: DnsRecord, d: CustomDomainSetup) => (r.purpose === "ownership" ? d.ownership : r.purpose === "routing" ? d.routing : d.status !== "pending");

/**
 * Custom domain setup (spec §12.9): the DNS records the agency adds at its domain provider, whether each is
 * seen yet, and what is missing. The API checks DNS by itself (often at first, then less); "Check now" asks at once.
 */
export const DomainSetup: FC<{ agencyId: string; canCheck: boolean }> = ({ agencyId, canCheck }) => {
    const setup = useDomainSetup(agencyId);
    const check = useCheckDomain(agencyId);

    if (setup.isPending) return <Skeleton className="h-40 w-full rounded-lg" />;
    if (setup.isError)
        return (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-hairline p-4 text-[14px]">
                <span className="text-muted-text">{setup.error.message}</span>
                <Button type="button" variant="secondary" size="sm" onClick={() => void setup.refetch()}>
                    <RotateCw /> Retry
                </Button>
            </div>
        );
    const d = setup.data;
    if (!d.domain || d.status === "none") return null;
    const s = STATUS[d.status];
    const live = d.status === "active";

    return (
        <section aria-label="Domain setup" className="flex flex-col gap-4 rounded-lg border border-hairline p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                    <Globe className="size-5 flex-none text-muted-text" />
                    <span className="truncate font-semibold">{d.domain}</span>
                </div>
                <span className={cn("inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-semibold", s.className)}>
                    <s.icon className="size-4" /> {s.label}
                </span>
            </div>

            {live ? (
                <p className="flex flex-wrap items-center gap-1.5 text-[14px]">
                    <ShieldCheck className="size-4 text-success" /> Your travellers can open
                    <a href={`https://${d.domain}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                        https://{d.domain} <ExternalLink className="size-3.5" />
                    </a>
                    and see your brand. Keep the records below in place.
                </p>
            ) : (
                <p className="text-[14px] text-muted-text">
                    Add {d.records.length === 1 ? "this record" : "these records"} at the company where you manage {d.apex ? d.domain : "your domain"}'s DNS (where you bought it, or Cloudflare). We check by
                    ourselves and this page updates when it's live.
                </p>
            )}

            {/* Phones: one card per record. */}
            <ul className="flex flex-col gap-2 md:hidden">
                {d.records.map((r) => (
                    <li key={`${r.type}-${r.host}-${r.value}`} className="rounded-md border border-hairline p-3 text-[14px]">
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="font-semibold">{r.type}</span>
                            <RecordState ok={found(r, d)} />
                        </div>
                        <Field label="Name" value={r.name} hint={r.name !== r.host ? r.host : undefined} />
                        <Field label="Value" value={r.value} />
                        <p className="mt-1 text-[12px] text-muted-text">{PURPOSE[r.purpose]}</p>
                    </li>
                ))}
            </ul>
            {/* Larger screens: a table, like the DNS provider's. */}
            <div className="hidden md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-20">Type</TableHead>
                            <TableHead>Name</TableHead>
                            <TableHead>Value</TableHead>
                            <TableHead className="w-28 text-right">Status</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {d.records.map((r) => (
                            <TableRow key={`${r.type}-${r.host}-${r.value}`}>
                                <TableCell className="align-top font-semibold">
                                    {r.type}
                                    <span className="block text-[12px] font-normal text-muted-text">{PURPOSE[r.purpose]}</span>
                                </TableCell>
                                <TableCell className="align-top">
                                    <CopyValue value={r.name} />
                                    {r.name !== r.host && <span className="block text-[12px] text-muted-text">{r.host}</span>}
                                </TableCell>
                                <TableCell className="align-top">
                                    <CopyValue value={r.value} />
                                </TableCell>
                                <TableCell className="text-right align-top">
                                    <RecordState ok={found(r, d)} />
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>

            {!live && d.problems.length > 0 && (
                <ul className="flex list-disc flex-col gap-1 rounded-md bg-surface-soft py-3 pl-8 pr-3 text-[14px]">
                    {d.problems.map((p) => (
                        <li key={p}>{p}</li>
                    ))}
                </ul>
            )}

            {!live && (
                <ul className="flex flex-col gap-1 text-[13px] text-muted-text">
                    <li>· Some providers want the full name ({d.records[0]?.host}); most want only the part before your domain, as shown.</li>
                    <li>· On Cloudflare, set the records to "DNS only" (grey cloud).</li>
                    {d.apex && <li>· A bare domain needs an A record. A subdomain such as trips.{d.domain} is simpler and works with every provider.</li>}
                    <li>· New records usually show within an hour (rarely up to 48 hours). Then HTTPS is set up for you in a few minutes.</li>
                </ul>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline pt-3 text-[13px] text-muted-text">
                <span>
                    {d.checked_at ? `Checked ${formatAgo(d.checked_at)}` : "Not checked yet"}
                    {!live && d.next_check_at ? ` · next check ${formatIn(d.next_check_at)}` : ""}
                </span>
                {canCheck && (
                    <Button type="button" variant="secondary" size="sm" onClick={() => check.mutate()} loading={check.isPending}>
                        <RotateCw /> Check now
                    </Button>
                )}
            </div>
        </section>
    );
};

/** "in about 4 min" / "in about 2 h" / "any moment". */
const formatIn = (at: string) => {
    const min = Math.round((new Date(at).getTime() - Date.now()) / 60_000);
    if (min <= 0) return "any moment";
    return min < 90 ? `in about ${min} min` : `in about ${Math.round(min / 60)} h`;
};

const RecordState: FC<{ ok: boolean }> = ({ ok }) =>
    ok ? (
        <span className="inline-flex items-center gap-1 text-[13px] font-medium text-success">
            <CheckCircle2 className="size-4" /> Found
        </span>
    ) : (
        <span className="inline-flex items-center gap-1 text-[13px] text-muted-text">
            <Hourglass className="size-4" /> Waiting
        </span>
    );

const CopyValue: FC<{ value: string }> = ({ value }) => (
    <button type="button" onClick={() => void copy(value)} className="group inline-flex max-w-full items-start gap-1.5 rounded text-left font-mono text-[13px] outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-primary" aria-label={`Copy ${value}`}>
        <span className="break-all">{value}</span>
        <Copy className="mt-0.5 size-3.5 flex-none text-muted-text group-hover:text-primary" />
    </button>
);

const Field: FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
    <div className="mb-1.5">
        <span className="block text-[12px] text-muted-text">{label}</span>
        <CopyValue value={value} />
        {hint && <span className="block text-[12px] text-muted-text">{hint}</span>}
    </div>
);
