import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deleteSummary, getIntegrationHealth, getJobs, getSummaries, getUsageStats, regenerateSummary, retryJob } from "../services/admin.services";
import type { JobsQuery, SummariesQuery, SummaryActionInput } from "../interfaces/admin.interfaces";
import { toast } from "@/hooks/use-toast";

export const ADMIN_KEY = ["admin"] as const;
const JOBS_KEY = ["admin", "jobs"] as const;
const SUMMARIES_KEY = ["admin", "summaries"] as const;

/** Operator data is never useful offline and must not linger in the persisted cache. */
const live = { gcTime: 5 * 60_000, staleTime: 15_000, networkMode: "online" as const };

export const useIntegrationHealth = () => useQuery({ queryKey: [...ADMIN_KEY, "integrations"], queryFn: getIntegrationHealth, refetchInterval: 30_000, ...live });

export const useUsageStats = (days: number) => useQuery({ queryKey: [...ADMIN_KEY, "usage", days], queryFn: () => getUsageStats(days), ...live });

export const useJobs = (query: JobsQuery) =>
    useInfiniteQuery({
        queryKey: [...JOBS_KEY, query],
        queryFn: ({ pageParam }) => getJobs({ ...query, cursor: pageParam }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
        ...live,
    });

export const useSummaries = (query: SummariesQuery) =>
    useInfiniteQuery({
        queryKey: [...SUMMARIES_KEY, query],
        queryFn: ({ pageParam }) => getSummaries({ ...query, cursor: pageParam }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (last) => last.meta.next_cursor ?? undefined,
        ...live,
    });

export const useRetryJob = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => retryJob(id),
        onSuccess: (job) => {
            qc.invalidateQueries({ queryKey: JOBS_KEY });
            toast({ title: "Job queued for retry", description: job.type, duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not retry the job", description: error.message, variant: "error" });
        },
    });
};

export const useRegenerateSummary = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (input: SummaryActionInput) => regenerateSummary(input),
        onSuccess: (r) => {
            qc.invalidateQueries({ queryKey: SUMMARIES_KEY });
            qc.invalidateQueries({ queryKey: JOBS_KEY });
            toast({ title: "Regeneration queued", description: `${r.queued} summar${r.queued === 1 ? "y" : "ies"} will be rewritten shortly.` });
        },
        onError: (error: Error) => {
            toast({ title: "Could not regenerate", description: error.message, variant: "error" });
        },
    });
};

export const useDeleteSummary = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (input: SummaryActionInput) => deleteSummary(input),
        onSuccess: (r) => {
            qc.invalidateQueries({ queryKey: SUMMARIES_KEY });
            qc.invalidateQueries({ queryKey: ["places"] });
            toast({ title: "Summary deleted", description: `${r.deleted} summar${r.deleted === 1 ? "y" : "ies"} removed.`, duration: 2000 });
        },
        onError: (error: Error) => {
            toast({ title: "Could not delete the summary", description: error.message, variant: "error" });
        },
    });
};
