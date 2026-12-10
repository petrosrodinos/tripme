import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { generateDayPlan, getAlternativeStop } from "../services/day-plans.services";
import {
    DayPlanPhases,
    type AlternativeStopInput,
    type DayPlan,
    type DayPlanInput,
    type DayPlanStreamState,
    type PlanProgress,
    type TooFewResult,
} from "../interfaces/day-plans.interfaces";
import { toast } from "@/hooks/use-toast";

const IDLE: DayPlanStreamState = { phase: DayPlanPhases.IDLE, steps: [], plan: null, tooFew: null, error: null };

/**
 * Streams a day plan (§3.9): progress steps as they arrive, then the plan (or "too few places").
 * `cancel()` aborts the request; the server stops work when the client disconnects.
 */
export const useGenerateDayPlan = () => {
    const [state, setState] = useState<DayPlanStreamState>(IDLE);
    const controllerRef = useRef<AbortController | null>(null);

    useEffect(() => () => controllerRef.current?.abort(), []);

    const start = useCallback((input: DayPlanInput) => {
        controllerRef.current?.abort();
        const controller = new AbortController();
        controllerRef.current = controller;
        setState({ ...IDLE, phase: DayPlanPhases.RUNNING });
        let finished = false;
        generateDayPlan(input, {
            signal: controller.signal,
            onEvent: ({ event, data }) => {
                if (controller.signal.aborted) return;
                if (event === "progress") {
                    setState((s) => ({ ...s, steps: [...s.steps.filter((x) => x.step !== (data as PlanProgress).step), data as PlanProgress] }));
                } else if (event === "plan") {
                    finished = true;
                    setState((s) => ({ ...s, phase: DayPlanPhases.DONE, plan: data as DayPlan }));
                    toast({ title: "Your plan is ready", duration: 1500 });
                } else if (event === "too_few") {
                    finished = true;
                    setState((s) => ({ ...s, phase: DayPlanPhases.TOO_FEW, tooFew: data as TooFewResult }));
                } else if (event === "error") {
                    finished = true;
                    const message = (data as { message?: string })?.message ?? "We couldn't build a plan right now. Try again.";
                    setState((s) => ({ ...s, phase: DayPlanPhases.ERROR, error: message }));
                    toast({ title: "Couldn't build a plan", description: message, variant: "error" });
                }
            },
        })
            .then(() => {
                if (controller.signal.aborted || finished) return;
                const message = "The planner stopped before finishing. Try again.";
                setState((s) => ({ ...s, phase: DayPlanPhases.ERROR, error: message }));
                toast({ title: "Couldn't build a plan", description: message, variant: "error" });
            })
            .catch((error: Error) => {
                if (controller.signal.aborted) return;
                setState((s) => ({ ...s, phase: DayPlanPhases.ERROR, error: error.message }));
                toast({ title: "Couldn't build a plan", description: error.message, variant: "error" });
            });
    }, []);

    const cancel = useCallback(() => {
        controllerRef.current?.abort();
        controllerRef.current = null;
        setState(IDLE);
    }, []);

    const reset = useCallback(() => {
        controllerRef.current?.abort();
        controllerRef.current = null;
        setState(IDLE);
    }, []);

    return { ...state, start, cancel, reset };
};

/** "Suggest another" for one stop of a draft plan. */
export const useAlternativeStop = () =>
    useMutation({
        mutationFn: (input: AlternativeStopInput) => getAlternativeStop(input),
        onSuccess: (result) => {
            if (result.stop) toast({ title: "Swapped in another place", description: result.stop.label, duration: 2000 });
            else toast({ title: "No other places nearby", description: result.message, variant: "error" });
        },
        onError: (error: Error) => {
            toast({ title: "Couldn't suggest another place", description: error.message, variant: "error" });
        },
    });
