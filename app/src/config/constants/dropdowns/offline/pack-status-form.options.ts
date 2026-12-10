import type { OfflinePackSource, OfflinePackStatus, PackDownloadPhase } from "@/features/offline-packs/interfaces/offline-packs.interfaces";

export const PackStatusFormOptions: { id: OfflinePackStatus; label: string }[] = [
    { id: "BUILDING", label: "Preparing" },
    { id: "READY", label: "Ready to download" },
    { id: "FAILED", label: "Couldn't be prepared" },
];

export const getPackStatusLabel = (id: string) => PackStatusFormOptions.find((o) => o.id === id)?.label ?? id;

export const PackDownloadPhaseFormOptions: { id: PackDownloadPhase; label: string }[] = [
    { id: "BUILDING", label: "Preparing places and summaries on the server…" },
    { id: "DOWNLOADING", label: "Downloading" },
    { id: "SAVING", label: "Saving to this device…" },
    { id: "FAILED", label: "Download failed" },
];

export const getPackDownloadPhaseLabel = (id: PackDownloadPhase) => PackDownloadPhaseFormOptions.find((o) => o.id === id)?.label ?? id;

export const PackSourceFormOptions: { id: OfflinePackSource; label: string }[] = [
    { id: "AREA", label: "Map area" },
    { id: "LIST", label: "List" },
    { id: "ROUTE", label: "Route" },
];

export const getPackSourceLabel = (id: string) => PackSourceFormOptions.find((o) => o.id === id)?.label ?? id;
