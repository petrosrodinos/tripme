import type { FC } from "react";
import { Skeleton } from "@/components/ui/skeleton";

export const TableSkeleton: FC<{ rows?: number }> = ({ rows = 6 }) => (
    <div className="space-y-2 rounded-lg border border-hairline p-3">
        <Skeleton className="h-6 w-full" />
        {Array.from({ length: rows }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
        ))}
    </div>
);
