import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";

export const agencySchema = z.object({
    name: z.string().trim().min(1, "Enter the agency's name").max(80, "Use at most 80 characters"),
});
export type AgencyFormValues = z.infer<typeof agencySchema>;

export const staffSchema = z.object({
    email: z.string().trim().min(1, "Enter their email").email("Enter a valid email"),
    role: z.enum(["OWNER", "GUIDE"]),
});
export type StaffFormValues = z.infer<typeof staffSchema>;

export const tripSchema = z
    .object({
        name: z.string().trim().min(1, "Enter a name for the trip").max(80, "Use at most 80 characters"),
        description: z.string().trim().max(2000, "Use at most 2000 characters"),
        starts_on: z.string().min(1, "Pick the first day"),
        ends_on: z.string().min(1, "Pick the last day"),
    })
    .refine((v) => !v.starts_on || !v.ends_on || v.ends_on >= v.starts_on, { path: ["ends_on"], message: "The last day can't be before the first" });
export type TripFormValues = z.infer<typeof tripSchema>;

export const tripGroupSchema = z.object({
    name: z.string().trim().min(1, "Enter a name, e.g. Bus 1").max(60, "Use at most 60 characters"),
    guide_ids: z.array(z.string()),
});
export type TripGroupFormValues = z.infer<typeof tripGroupSchema>;

export const travellerInviteSchema = z
    .object({
        name: z.string().trim().max(80, "Use at most 80 characters"),
        phone: z
            .string()
            .trim()
            .refine((v) => !v || isValidPhoneNumber(v), { message: "Enter a valid phone number" }),
        email: z.string().trim().email("Enter a valid email").or(z.literal("")),
    })
    .refine((v) => !!v.phone || !!v.email, { path: ["phone"], message: "Enter a phone number or an email" });
export type TravellerInviteFormValues = z.infer<typeof travellerInviteSchema>;

export const staffProfileSchema = z.object({
    role: z.enum(["OWNER", "GUIDE"]),
    job_title: z.string().trim().max(80, "At most 80 characters"),
    languages: z.string().trim().max(120, "At most 120 characters"),
    notes: z.string().trim().max(2000, "At most 2000 characters"),
});
export type StaffProfileFormValues = z.infer<typeof staffProfileSchema>;
