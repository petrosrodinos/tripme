import type { TravellerProfile, TravellerProfileInput } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { nullify, type TravellerProfileFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";
import { toE164 } from "@/lib/phone";

const PHONE_FIELDS = new Set<keyof TravellerProfileFormValues>(["insurance_phone", "emergency_contact_phone"]);

export const PROFILE_KEYS: (keyof TravellerProfileFormValues)[] = [
    "full_name",
    "date_of_birth",
    "nationality",
    "preferred_language",
    "blood_type",
    "allergies",
    "medications",
    "dietary",
    "medical_notes",
    "insurance_provider",
    "insurance_policy",
    "insurance_phone",
    "emergency_contact_name",
    "emergency_contact_relation",
    "emergency_contact_phone",
];

/** Form values for a stored profile (empty when there is none; phones as the phone input expects them). */
export const profileDefaults = (p?: TravellerProfile | null): TravellerProfileFormValues =>
    Object.fromEntries(PROFILE_KEYS.map((k) => [k, PHONE_FIELDS.has(k) ? toE164(p?.[k]) : (p?.[k] ?? "")])) as TravellerProfileFormValues;

/**
 * The API payload for the form: empty fields become `null` (cleared). With `only`, just those fields are sent, so a
 * customer's private details the agency can't see are never overwritten by the blanks of a form it didn't fill in.
 */
export const profileInput = (values: TravellerProfileFormValues, only?: Partial<Record<keyof TravellerProfileFormValues, boolean | undefined>>): TravellerProfileInput => {
    const all = nullify(values) as TravellerProfileInput;
    if (!only) return all;
    return Object.fromEntries(Object.entries(all).filter(([k]) => only[k as keyof TravellerProfileFormValues])) as TravellerProfileInput;
};
