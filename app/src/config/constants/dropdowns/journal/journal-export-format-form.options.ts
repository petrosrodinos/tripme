import { JournalExportFormats, type JournalExportFormat } from "@/features/journal/interfaces/journal.interfaces";

export const JournalExportFormatFormOptions: { id: JournalExportFormat; label: string; description: string }[] = [
    { id: JournalExportFormats.CSV, label: "CSV spreadsheet", description: "Name, category, coordinates, date, city, note" },
    { id: JournalExportFormats.GPX, label: "GPX waypoints", description: "For maps and GPS apps" },
];
