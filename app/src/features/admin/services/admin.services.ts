import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { BackgroundJob, IntegrationHealth, JobsPage, JobsQuery, SummariesPage, SummariesQuery, SummaryActionInput, UsageStats } from "../interfaces/admin.interfaces";

export const getIntegrationHealth = async (): Promise<IntegrationHealth[]> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.admin.integrations);
        return response.data.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load integration health.");
    }
};

export const getUsageStats = async (days: number): Promise<UsageStats> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.admin.usage, { params: { days } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load usage.");
    }
};

export const getJobs = async (query: JobsQuery & { cursor?: string }): Promise<JobsPage> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.admin.jobs, { params: { ...query, limit: 30 } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load jobs.");
    }
};

export const retryJob = async (id: string): Promise<BackgroundJob> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.admin.job_retry(id));
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't retry the job.");
    }
};

export const getSummaries = async (query: SummariesQuery & { cursor?: string }): Promise<SummariesPage> => {
    try {
        const response = await axiosInstance.get(ApiRoutes.admin.summaries, { params: { ...query, limit: 30 } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't load summaries.");
    }
};

export const regenerateSummary = async ({ placeId, lang, length }: SummaryActionInput): Promise<{ queued: number }> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.admin.summary_regenerate(placeId), { lang, length });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't regenerate the summary.");
    }
};

export const deleteSummary = async ({ placeId, lang, length }: SummaryActionInput): Promise<{ deleted: number }> => {
    try {
        const response = await axiosInstance.delete(ApiRoutes.admin.summary(placeId), { data: { lang, length } });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't delete the summary.");
    }
};
