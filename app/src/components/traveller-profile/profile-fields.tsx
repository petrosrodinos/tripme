import type { ReactNode } from "react";
import type { Control, FieldPath, FieldValues } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Textarea } from "@/components/ui/textarea";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import type { TravellerProfileFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";

type Kind = "text" | "area" | "tel" | "date";
interface Field {
    name: keyof TravellerProfileFormValues;
    label: string;
    kind?: Kind;
    placeholder?: string;
    /** Spans both columns. */
    wide?: boolean;
}

const SECTIONS: { title: string; fields: Field[] }[] = [
    {
        title: "About",
        fields: [
            { name: "full_name", label: "Full name (as on the passport)", placeholder: "e.g. Maria Papadopoulou", wide: true },
            { name: "date_of_birth", label: "Date of birth", kind: "date" },
            { name: "nationality", label: "Nationality", placeholder: "e.g. Greek" },
            { name: "preferred_language", label: "Preferred language", placeholder: "e.g. English" },
        ],
    },
    {
        title: "Health",
        fields: [
            { name: "blood_type", label: "Blood type", placeholder: "e.g. A+" },
            { name: "allergies", label: "Allergies", kind: "area", placeholder: "e.g. penicillin, peanuts", wide: true },
            { name: "medications", label: "Medication", kind: "area", placeholder: "e.g. insulin, twice a day", wide: true },
            { name: "dietary", label: "Dietary needs", kind: "area", placeholder: "e.g. vegetarian, halal, gluten-free", wide: true },
            { name: "medical_notes", label: "Medical and mobility notes", kind: "area", placeholder: "e.g. asthma, walking stick, anything a guide should know", wide: true },
        ],
    },
    {
        title: "Travel insurance",
        fields: [
            { name: "insurance_provider", label: "Insurer", placeholder: "e.g. Allianz Travel" },
            { name: "insurance_policy", label: "Policy number", placeholder: "e.g. TRV-1234567" },
            { name: "insurance_phone", label: "Insurance emergency phone", kind: "tel", placeholder: "Phone number", wide: true },
        ],
    },
    {
        title: "Emergency contact",
        fields: [
            { name: "emergency_contact_name", label: "Name", placeholder: "e.g. Nikos Papadopoulos" },
            { name: "emergency_contact_relation", label: "Relationship", placeholder: "e.g. husband" },
            { name: "emergency_contact_phone", label: "Phone", kind: "tel", placeholder: "Phone number", wide: true },
        ],
    },
];

interface Props<T extends FieldValues> {
    control: Control<T>;
    /** Path of the profile inside the form values, e.g. "profile" (omit when the form is the profile). */
    path?: string;
    /** Shown above the fields. */
    intro?: ReactNode;
    placeholderOverride?: string;
}

/**
 * Every emergency and health field, in one layout. The traveller's emergency card (app) and the customer
 * (agency console) both render this, so the two can never drift apart: same fields, same labels, same validation.
 */
export const TravellerProfileFields = <T extends FieldValues>({ control, path, intro, placeholderOverride }: Props<T>) => (
    <div className="flex flex-col gap-5">
        {intro}
        {SECTIONS.map((section) => (
            <fieldset key={section.title} className="grid gap-4 sm:grid-cols-2">
                <legend className="mb-1 text-[13px] font-semibold uppercase tracking-wide text-muted-text sm:col-span-2">{section.title}</legend>
                {section.fields.map((f) => (
                    <FormField
                        key={f.name}
                        control={control}
                        name={(path ? `${path}.${f.name}` : f.name) as FieldPath<T>}
                        render={({ field }) => (
                            <FormItem className={f.wide ? "sm:col-span-2" : undefined}>
                                <FormLabel>{f.label}</FormLabel>
                                <FormControl>
                                    {f.kind === "area" ? (
                                        <Textarea rows={2} placeholder={placeholderOverride ?? f.placeholder} {...field} />
                                    ) : f.kind === "tel" ? (
                                        <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="off" placeholder={f.placeholder} {...field} />
                                    ) : (
                                        <Input type={f.kind === "date" ? "date" : undefined} placeholder={placeholderOverride ?? f.placeholder} {...field} />
                                    )}
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                ))}
            </fieldset>
        ))}
    </div>
);
