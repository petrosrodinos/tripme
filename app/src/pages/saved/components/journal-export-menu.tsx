import type { FC } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { JournalExportFormatFormOptions } from "@/config/constants/dropdowns/journal/journal-export-format-form.options";
import { useExportJournal } from "@/features/journal/hooks/use-journal";

/** CSV / GPX export of every visited place (§3.12). Needs a connection. */
export const JournalExportMenu: FC<{ online: boolean; disabled?: boolean }> = ({ online, disabled }) => {
    const exportJournal = useExportJournal();
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="sm" disabled={!online || disabled} loading={exportJournal.isPending} title={online ? undefined : "Exporting needs a connection"}>
                    {!exportJournal.isPending && <Download />} Export
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>All visited places</DropdownMenuLabel>
                {JournalExportFormatFormOptions.map((o) => (
                    <DropdownMenuItem key={o.id} onSelect={() => exportJournal.mutate(o.id)} className="flex-col items-start gap-0">
                        <span className="font-medium">{o.label}</span>
                        <span className="caption text-muted-text">{o.description}</span>
                    </DropdownMenuItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
    );
};
