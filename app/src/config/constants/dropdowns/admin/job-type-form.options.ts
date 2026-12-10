export const JobTypeFormOptions: { id: string; label: string }[] = [
    { id: "SUMMARY_PREWARM", label: "Summary pre-warm" },
    { id: "SUMMARY_REGENERATE", label: "Summary regenerate" },
    { id: "OFFLINE_PACK_BUILD", label: "Offline pack build" },
    { id: "OFFLINE_PACK_FINALIZE", label: "Offline pack finalize" },
    { id: "JOURNAL_FILE_DELETE", label: "Journal photo cleanup" },
];

export const JobTypeFilterOptions: { id: string; label: string }[] = [{ id: "all", label: "All types" }, ...JobTypeFormOptions];

export const getJobTypeLabel = (id: string) => JobTypeFormOptions.find((o) => o.id === id)?.label ?? id;
