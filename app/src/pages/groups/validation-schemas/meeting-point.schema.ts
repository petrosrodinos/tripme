import { z } from "zod";

export const MEETING_NAME_MAX = 80;

export const MeetingSources = { CURRENT: "current", SEARCH: "search" } as const;
export type MeetingSource = (typeof MeetingSources)[keyof typeof MeetingSources];

const spotSchema = z.object({
    lat: z.number(),
    lng: z.number(),
    label: z.string(),
    place_id: z.string().optional(),
    google_place_id: z.string().optional(),
});

export const meetingPointSchema = z.object({
    name: z.string().trim().min(1, { message: "Name the meeting point" }).max(MEETING_NAME_MAX, { message: `Use at most ${MEETING_NAME_MAX} characters` }),
    source: z.enum([MeetingSources.CURRENT, MeetingSources.SEARCH]),
    spot: spotSchema.nullable().refine((v) => v !== null, { message: "Choose where to meet" }),
    /** Trip groups: when to be there, as a local "YYYY-MM-DDTHH:mm" (empty = no time). */
    meet_at: z.string().optional(),
});

export type MeetingPointFormValues = z.infer<typeof meetingPointSchema>;
export type MeetingSpot = z.infer<typeof spotSchema>;
