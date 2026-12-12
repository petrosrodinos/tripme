import { useEffect, useRef, useState, type ChangeEvent, type FC } from "react";
import { AlertTriangle, CheckCircle2, FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCreateInvites } from "@/features/groups/hooks/use-groups";
import type { BulkInviteResult, BulkInviteRow } from "@/features/groups/interfaces/groups.interfaces";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { travellersFromCsv } from "../utils/csv";

const MAX_ROWS = 200;
const MAX_BYTES = 1024 * 1024;

interface CsvImportDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    group: { id: string; name: string };
}

/** Upload a CSV of travellers (name, phone, email), check it, then invite everyone in one go. */
export const CsvImportDialog: FC<CsvImportDialogProps> = ({ open, onOpenChange, group }) => {
    const importRows = useCreateInvites();
    const fileRef = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<string | null>(null);
    const [rows, setRows] = useState<BulkInviteRow[]>([]);
    const [columns, setColumns] = useState<string[]>([]);
    const [result, setResult] = useState<BulkInviteResult | null>(null);

    useEffect(() => {
        if (open) {
            setFile(null);
            setRows([]);
            setColumns([]);
            setResult(null);
        }
    }, [open]);

    const close = (next: boolean) => {
        if (!next && importRows.isPending) return;
        onOpenChange(next);
    };

    const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        if (f.size > MAX_BYTES) return toast({ title: "That file is too big", description: "Use a CSV under 1 MB.", variant: "error" });
        const parsed = travellersFromCsv(await f.text());
        if (!parsed.rows.length) return toast({ title: "No travellers found", description: "Use a CSV with a name, phone and/or email column.", variant: "error" });
        setFile(f.name);
        setRows(parsed.rows.slice(0, MAX_ROWS));
        setColumns(parsed.columns);
        setResult(null);
    };

    const failed = new Map((result?.results ?? []).filter((r) => !r.ok).map((r) => [r.index, r.error ?? "Skipped"]));

    return (
        <Dialog open={open} onOpenChange={close}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>Import travellers into {group.name}</DialogTitle>
                    <DialogDescription>
                        A CSV with a header row: <span className="font-medium text-ink">name</span>, <span className="font-medium text-ink">phone</span> (international format, +30…) and/or{" "}
                        <span className="font-medium text-ink">email</span>. Up to {MAX_ROWS} rows. Everyone gets an invite; emails get the join link.
                    </DialogDescription>
                </DialogHeader>

                <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void onFile(e)} aria-label="CSV file" />
                {!rows.length ? (
                    <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-hairline px-6 py-10 text-center outline-none hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-primary"
                    >
                        <FileUp className="size-7 text-muted-text" />
                        <span className="font-medium">Choose a CSV file</span>
                        <span className="text-[13px] text-muted-text">Exported from your booking system or a spreadsheet</span>
                    </button>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[14px]">
                            <span>
                                <span className="font-medium">{file}</span> · {rows.length} traveller{rows.length === 1 ? "" : "s"} · columns: {columns.join(", ") || "none recognised"}
                            </span>
                            {!result && (
                                <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()} disabled={importRows.isPending}>
                                    Choose another file
                                </Button>
                            )}
                        </div>
                        {result && (
                            <div className={cn("flex items-center gap-2 rounded-md px-3 py-2.5 text-[14px]", result.failed ? "bg-warning/12 text-ink" : "bg-success/12 text-ink")}>
                                {result.failed ? <AlertTriangle className="size-4 text-warning" /> : <CheckCircle2 className="size-4 text-success" />}
                                {result.created} invited{result.failed ? ` · ${result.failed} skipped (see below)` : ""}
                            </div>
                        )}
                        <div className="max-h-[45vh] overflow-auto rounded-lg border border-hairline">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Name</TableHead>
                                        <TableHead>Phone</TableHead>
                                        <TableHead>Email</TableHead>
                                        {result && <TableHead>Result</TableHead>}
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.map((r, i) => (
                                        <TableRow key={i}>
                                            <TableCell className="max-w-[180px] truncate">{r.name ?? "—"}</TableCell>
                                            <TableCell className="whitespace-nowrap tabular-nums">{r.phone ?? "—"}</TableCell>
                                            <TableCell className="max-w-[200px] truncate">{r.email ?? "—"}</TableCell>
                                            {result && <TableCell className={cn("text-[13px]", failed.has(i) ? "text-error" : "text-success")}>{failed.get(i) ?? "Invited"}</TableCell>}
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </>
                )}

                <DialogFooter className="gap-2">
                    <Button type="button" variant="secondary" onClick={() => close(false)} disabled={importRows.isPending}>
                        {result ? "Done" : "Cancel"}
                    </Button>
                    {!result && (
                        <Button type="button" disabled={!rows.length} loading={importRows.isPending} onClick={() => importRows.mutate({ id: group.id, rows }, { onSuccess: setResult })}>
                            Invite {rows.length || ""} traveller{rows.length === 1 ? "" : "s"}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
