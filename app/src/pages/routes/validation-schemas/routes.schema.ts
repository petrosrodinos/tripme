import { z } from "zod";
import { DAY_PLAN_LIMITS } from "@/features/day-plans/interfaces/day-plans.interfaces";
import { planSpanMinutes } from "../utils/route.utils";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const SaveRouteSchema = z.object({
    name: z.string().trim().min(1, { message: "Give it a name" }).max(100, { message: "Use at most 100 characters" }),
});
export type SaveRouteFormValues = z.infer<typeof SaveRouteSchema>;

const endpoint = z.union([
    z.object({ type: z.literal("current") }),
    z.object({
        type: z.literal("place"),
        label: z.string(),
        lat: z.number(),
        lng: z.number(),
        place_id: z.string().optional(),
        google_place_id: z.string().optional(),
        category: z.string().optional(),
    }),
]);

export const DayPlanFormSchema = z
    .object({
        start: endpoint.nullable(),
        end_mode: z.enum(["same", "place", "anywhere"]),
        end: endpoint.nullable(),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Choose a date" }),
        start_time: z.string().regex(TIME_RE, { message: "Choose a start time" }),
        length_mode: z.enum(["duration", "end_time"]),
        duration_hours: z.number().int().min(DAY_PLAN_LIMITS.minHours).max(DAY_PLAN_LIMITS.maxHours),
        end_time: z.string(),
        mode: z.enum(["WALK", "BICYCLE", "DRIVE"]),
        categories: z.array(z.string()).min(1, { message: "Pick at least one interest" }),
        interests: z.string().max(DAY_PLAN_LIMITS.interestsMax, { message: `Use at most ${DAY_PLAN_LIMITS.interestsMax} characters` }),
        pace: z.enum(["RELAXED", "NORMAL", "PACKED"]),
        coffee_break: z.boolean(),
        lunch_break: z.boolean(),
        free_only: z.boolean(),
        wheelchair_only: z.boolean(),
        prefer_indoor_if_rain: z.boolean(),
    })
    .refine((d) => !!d.start, { message: "Choose where to start", path: ["start"] })
    .refine((d) => d.end_mode !== "place" || !!d.end, { message: "Choose where to end", path: ["end"] })
    .refine((d) => d.length_mode !== "end_time" || TIME_RE.test(d.end_time), { message: "Choose an end time", path: ["end_time"] })
    .refine(
        (d) => {
            if (d.length_mode !== "end_time" || !TIME_RE.test(d.end_time) || !TIME_RE.test(d.start_time)) return true;
            const m = planSpanMinutes(d.start_time, d.end_time);
            return m >= DAY_PLAN_LIMITS.minHours * 60 && m <= DAY_PLAN_LIMITS.maxHours * 60;
        },
        { message: `The plan must be ${DAY_PLAN_LIMITS.minHours}–${DAY_PLAN_LIMITS.maxHours} hours long`, path: ["end_time"] },
    );

export type DayPlanFormValues = z.infer<typeof DayPlanFormSchema>;

/** Inline "New list" name in "Save stops to a list" (API max 60 chars). */
export const NewListSchema = z.object({
    name: z.string().trim().min(1, { message: "Name the list" }).max(60, { message: "Use at most 60 characters" }),
});
export type NewListFormValues = z.infer<typeof NewListSchema>;
