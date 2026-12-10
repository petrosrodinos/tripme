import type { FC } from "react";
import { AlertTriangle, CheckCircle2, CloudDownload, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
    OfflinePackStatuses,
    PACK_STALE_DAYS,
    PackDownloadPhases,
    type OfflinePackEntry,
    type PackDownloadProgress,
} from "@/features/offline-packs/interfaces/offline-packs.interfaces";
import { getPackDownloadPhaseLabel, getPackSourceLabel, getPackStatusLabel } from "@/config/constants/dropdowns/offline/pack-status-form.options";
import { formatAgo, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatBytes } from "../utils/bytes";

interface PackRowProps {
    entry: OfflinePackEntry;
    progress: PackDownloadProgress | undefined;
    online: boolean;
    updating: boolean;
    onUpdate: () => void;
    onDownload: () => void;
    onDelete: () => void;
}

const DAY_MS = 86_400_000;

/** One offline area: size, date, place count, "Available offline" badge, progress, Update / Delete. */
export const PackRow: FC<PackRowProps> = ({ entry, progress, online, updating, onUpdate, onDownload, onDelete }) => {
    const { server, local, expired } = entry;
    const busy = !!progress && progress.phase !== PackDownloadPhases.FAILED;
    const building = server?.status === OfflinePackStatuses.BUILDING;
    const available = !!local && !expired;
    const placeCount = local?.place_count ?? server?.place_count ?? 0;
    const size = local?.size_bytes ?? server?.size_bytes ?? 0;
    const savedAt = local?.saved_at ?? null;
    const stale = !!savedAt && Date.now() - new Date(savedAt).getTime() > PACK_STALE_DAYS * DAY_MS;
    const canDownload = online && !busy && !local && server?.status === OfflinePackStatuses.READY;
    const canUpdate = online && !busy && !building && !!server;

    const meta = [
        placeCount ? `${placeCount} place${placeCount === 1 ? "" : "s"}` : null,
        size ? formatBytes(size) : null,
        server ? getPackSourceLabel(server.source) : null,
    ].filter(Boolean);

    const percent = progress && progress.phase === PackDownloadPhases.DOWNLOADING && progress.total ? Math.round((progress.done / progress.total) * 100) : progress?.phase === PackDownloadPhases.SAVING ? 100 : 0;

    return (
        <div className="border-b border-hairline-soft px-4 py-3.5 md:px-6">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-base font-semibold text-ink">{entry.name}</span>
                        {available && (
                            <span className="inline-flex h-[22px] items-center gap-1 rounded-full bg-success/12 px-2 text-xs font-semibold text-success">
                                <CheckCircle2 className="size-3.5" /> Available offline
                            </span>
                        )}
                        {expired && (
                            <span className="inline-flex h-[22px] items-center gap-1 rounded-full bg-warning/12 px-2 text-xs font-semibold text-warning">
                                <AlertTriangle className="size-3.5" /> Expired
                            </span>
                        )}
                    </div>
                    <div className="mt-0.5 text-[13px] font-medium text-muted-text num">{meta.join(" · ")}</div>
                    <div className={cn("text-[13px] font-medium num", stale || expired ? "text-warning" : "text-muted-text")}>
                        {savedAt
                            ? stale
                                ? `Saved ${formatAgo(savedAt)}`
                                : `Saved ${formatDate(savedAt)}`
                            : server && !busy
                              ? getPackStatusLabel(server.status)
                              : null}
                        {local?.expires_at && !expired && ` · Expires ${formatDate(local.expires_at, { day: "numeric", month: "short" })}`}
                    </div>
                    {expired && <p className="mt-1 text-[13px] text-body">Saved map data expires after 30 days. Update to keep using this area offline.</p>}
                    {!server && local && <p className="mt-1 text-[13px] text-muted-text">Only on this device — download the area again to refresh it.</p>}
                    {server?.status === OfflinePackStatuses.FAILED && !busy && <p className="mt-1 text-[13px] text-error">This pack couldn't be prepared. Try updating it.</p>}
                </div>
                <div className="-mr-2 flex flex-none items-center">
                    {canDownload && (
                        <Button variant="ghost" size="icon" aria-label={`Download ${entry.name}`} onClick={onDownload}>
                            <CloudDownload />
                        </Button>
                    )}
                    {canUpdate && (
                        <Button
                            variant={expired ? "default" : "ghost"}
                            size={expired ? "sm" : "icon"}
                            aria-label={`Update ${entry.name}`}
                            onClick={onUpdate}
                            loading={updating}
                            className={cn(expired && "mr-1")}
                        >
                            {!updating && <RefreshCw />}
                            {expired && "Update"}
                        </Button>
                    )}
                    <Button variant="ghost" size="icon" aria-label={`Delete ${entry.name}`} onClick={onDelete}>
                        <Trash2 className="text-muted-text" />
                    </Button>
                </div>
            </div>

            {progress && (
                <div className="mt-2.5" aria-live="polite">
                    {progress.phase === PackDownloadPhases.FAILED ? (
                        <p className="flex items-start gap-1.5 text-[13px] text-error">
                            <AlertTriangle className="mt-0.5 size-3.5 flex-none" /> {progress.error ?? getPackDownloadPhaseLabel(progress.phase)}
                        </p>
                    ) : (
                        <>
                            <div className="mb-1.5 flex justify-between text-[13px] font-medium text-muted-text num">
                                <span>
                                    {getPackDownloadPhaseLabel(progress.phase)}
                                    {progress.phase === PackDownloadPhases.DOWNLOADING && ` ${progress.done} of ${progress.total} places`}
                                </span>
                                {progress.phase !== PackDownloadPhases.BUILDING && <span>{percent}%</span>}
                            </div>
                            {progress.phase === PackDownloadPhases.BUILDING ? (
                                <div className="shimmer h-2 w-full overflow-hidden rounded-full bg-primary/20" role="progressbar" aria-label="Preparing pack" />
                            ) : (
                                <Progress value={percent} aria-label="Download progress" />
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
};
