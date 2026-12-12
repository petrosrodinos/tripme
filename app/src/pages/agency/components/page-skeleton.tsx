import type { FC } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Console page loading: title, a line, then a card grid. */
export const PageSkeleton: FC = () => (
    <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-4 w-1/4" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-28 w-full rounded-lg" />
            ))}
        </div>
    </div>
);
