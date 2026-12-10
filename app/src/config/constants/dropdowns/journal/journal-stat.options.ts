import type { JournalStats } from "@/features/journal/interfaces/journal.interfaces";

/** Labels for the journal stats tiles (singular / plural). */
export const JournalStatOptions: { id: keyof JournalStats; label: string; plural: string }[] = [
    { id: "places", label: "Place visited", plural: "Places visited" },
    { id: "cities", label: "City", plural: "Cities" },
    { id: "countries", label: "Country", plural: "Countries" },
];
