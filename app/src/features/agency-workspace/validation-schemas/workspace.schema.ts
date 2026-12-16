import { isValidPhoneNumber } from "react-phone-number-input";
import { z } from "zod";
import { isBareDomain } from "@/lib/domain";

export const optionalUrl = z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\/\S+\.\S+/.test(v), "Enter a full link (https://…)");
/** Optional phone from the shared phone input (E.164, e.g. +302101234567); empty = none. */
const optionalPhone = z
    .string()
    .trim()
    .refine((v) => !v || isValidPhoneNumber(v), "Enter a valid phone number");

/** A place picked with the shared Places field (components/places/place-autocomplete). */
const pickedPlace = z.object({
    name: z.string().max(200),
    address: z.string().max(300).nullable(),
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    google_place_id: z.string().nullable(),
    local_address: z.string().nullable().optional(),
});

export const brandingSchema = z.object({
    app_name: z.string().trim().max(40, "At most 40 characters"),
    brand_color: z
        .string()
        .trim()
        .refine((v) => !v || /^#[0-9a-fA-F]{6}$/.test(v), "Use a colour like #0f766e"),
    custom_domain: z
        .string()
        .trim()
        .toLowerCase()
        .refine((v) => !v || /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(v), "Enter a domain like trips.acme.com (no https://)")
        .refine((v) => !v || !isBareDomain(v), "Use a subdomain such as trips.youragency.com, not the bare domain"),
    website: optionalUrl,
    support_phone: optionalPhone,
    review_url: optionalUrl,
});
export type BrandingFormValues = z.infer<typeof brandingSchema>;

/**
 * A person's emergency and health details: the one form shape for both places they are edited, the traveller's
 * emergency card in the app and the customer in the agency console (see components/traveller-profile).
 */
export const travellerProfileSchema = z.object({
    full_name: z.string().trim().max(200),
    date_of_birth: z.string().refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use the format YYYY-MM-DD"),
    nationality: z.string().trim().max(80),
    preferred_language: z.string().trim().max(60),
    blood_type: z.string().trim().max(10),
    allergies: z.string().trim().max(1000, "At most 1000 characters"),
    medications: z.string().trim().max(1000, "At most 1000 characters"),
    dietary: z.string().trim().max(1000, "At most 1000 characters"),
    medical_notes: z.string().trim().max(2000, "At most 2000 characters"),
    insurance_provider: z.string().trim().max(120),
    insurance_policy: z.string().trim().max(120),
    insurance_phone: optionalPhone,
    emergency_contact_name: z.string().trim().max(120),
    emergency_contact_relation: z.string().trim().max(60),
    emergency_contact_phone: optionalPhone,
});
export type TravellerProfileFormValues = z.infer<typeof travellerProfileSchema>;

export const customerSchema = z
    .object({
        name: z.string().trim().max(80),
        email: z
            .string()
            .trim()
            .toLowerCase()
            .refine((v) => !v || z.string().email().safeParse(v).success, "Enter a valid email"),
        phone: optionalPhone,
        notes: z.string().max(4000, "At most 4000 characters"),
        tags: z.string().max(400),
        profile: travellerProfileSchema,
    })
    .refine((v) => !!(v.email || v.phone), { message: "Add an email or a phone", path: ["email"] });
export type CustomerFormValues = z.infer<typeof customerSchema>;

/** "vip, wine lovers" → ["vip", "wine lovers"] */
export const parseTags = (s: string) =>
    [
        ...new Set(
            s
                .split(",")
                .map((t) => t.trim().toLowerCase())
                .filter(Boolean)
        ),
    ]
        .slice(0, 12)
        .map((t) => t.slice(0, 30));

export const knowledgeSchema = z.object({
    title: z.string().trim().min(1, "Give the note a title").max(120, "At most 120 characters"),
    body: z.string().trim().min(1, "Write what the guide should know").max(20000, "At most 20 000 characters"),
});
export type KnowledgeFormValues = z.infer<typeof knowledgeSchema>;

const time = z
    .string()
    .trim()
    .refine((v) => !v || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Use 24-hour time, e.g. 09:30");

export const itinerarySchema = z
    .object({
        day: z.string().min(1, "Pick the day"),
        start_time: time,
        end_time: time,
        kind: z.enum(["STOP", "MEETING", "MEAL", "HOTEL", "TRANSFER", "FREE_TIME"]),
        title: z.string().trim().min(1, "Give the entry a title").max(120),
        notes: z.string().max(2000),
        group_id: z.string(),
        place: pickedPlace.nullable(),
        local_address: z.string().trim().max(300, "At most 300 characters"),
        outdoor: z.boolean(),
        notify: z.boolean(),
    })
    .refine((v) => !v.start_time || !v.end_time || v.end_time >= v.start_time, { message: "Ends before it starts", path: ["end_time"] });
export type ItineraryFormValues = z.infer<typeof itinerarySchema>;

export const partnerSchema = z.object({
    name: z.string().trim().min(1, "Name the place").max(120),
    category: z.enum(["RESTAURANT", "TASTING", "EXCURSION", "BOAT", "SHOP", "OTHER"]),
    description: z.string().max(500, "At most 500 characters"),
    price_text: z.string().trim().max(60),
    booking_url: optionalUrl,
    place: pickedPlace.nullable().refine((v) => v != null && v.lat != null && v.lng != null, "Search the place or its address and pick it"),
    trip_id: z.string(),
    active: z.boolean(),
});
export type PartnerFormValues = z.infer<typeof partnerSchema>;

export const tripSettingsSchema = z.object({
    drift_alert_m: z
        .string()
        .trim()
        .refine((v) => !v || (/^\d+$/.test(v) && Number(v) >= 100 && Number(v) <= 20000), "Between 100 and 20 000 metres, or empty to turn it off"),
    review_url: optionalUrl,
    next_trip_title: z.string().trim().max(120),
    next_trip_text: z.string().max(500, "At most 500 characters"),
    next_trip_url: optionalUrl,
});
export type TripSettingsFormValues = z.infer<typeof tripSettingsSchema>;

/** Empty strings → null for the API (clears the field). */
export const nullify = <T extends Record<string, unknown>>(v: T) =>
    Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === "" ? null : x])) as { [K in keyof T]: T[K] extends string ? string | null : T[K] };
