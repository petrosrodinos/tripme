import type { FC } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { JournalStatOptions } from "@/config/constants/dropdowns/journal/journal-stat.options";
import type { JournalStats as Stats } from "@/features/journal/interfaces/journal.interfaces";

/** Places visited · cities · countries (§3.12), across the whole journal. */
export const JournalStats: FC<{ stats: Stats | null }> = ({ stats }) => (
    <dl className="mt-3 grid grid-cols-3 gap-2">
        {JournalStatOptions.map((o) => (
            <div key={o.id} className="rounded-[10px] bg-surface-card px-3 py-2.5">
                <dd className="text-[22px] font-semibold leading-tight text-ink tabular-nums">{stats ? stats[o.id] : <Skeleton className="h-6 w-8" />}</dd>
                <dt className="caption mt-0.5 text-muted-text">{stats && stats[o.id] === 1 ? o.label : o.plural}</dt>
            </div>
        ))}
    </dl>
);
