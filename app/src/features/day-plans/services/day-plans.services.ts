import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import { streamSse, type SseEvent } from "@/lib/sse";
import type { AlternativeStopInput, AlternativeStopResult, DayPlanInput } from "../interfaces/day-plans.interfaces";

/**
 * Generates a day plan. The API streams `progress` events, then `plan`, `too_few` or `error` (SSE).
 * Resolves when the stream ends; aborting resolves quietly.
 */
export const generateDayPlan = (input: DayPlanInput, { signal, onEvent }: { signal: AbortSignal; onEvent: (event: SseEvent<unknown>) => void }) =>
    streamSse(ApiRoutes.day_plans.prefix, { method: "POST", body: input, signal, onEvent });

export const getAlternativeStop = async (input: AlternativeStopInput): Promise<AlternativeStopResult> => {
    try {
        const response = await axiosInstance.post(ApiRoutes.day_plans.alternative, input, { timeout: 30000 });
        return response.data;
    } catch (error) {
        throw toApiError(error, "Couldn't suggest another place.");
    }
};
