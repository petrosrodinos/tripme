import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";
import { optionalUrl } from "@/features/agency-workspace/validation-schemas/workspace.schema";

const email = z.string().trim().min(1, { message: "Enter your email" }).email({ message: "Enter a valid email" });
const newPassword = z.string().min(8, { message: "Use at least 8 characters" }).max(128, { message: "Use at most 128 characters" });

/** Optional E.164 phone (empty string = not given). */
export const optionalPhone = z
    .string()
    .trim()
    .refine((v) => !v || isValidPhoneNumber(v), { message: "Enter a valid phone number" });

/** Required E.164 phone. */
export const requiredPhone = z
    .string()
    .trim()
    .min(1, { message: "Enter your phone number" })
    .refine((v) => !v || isValidPhoneNumber(v), { message: "Enter a valid phone number" });

export const SignInSchema = z.object({
    email,
    password: z.string().min(1, { message: "Enter your password" }),
});

export const SignUpSchema = z.object({
    display_name: z.string().trim().max(60, { message: "Use at most 60 characters" }).optional(),
    email,
    phone: requiredPhone,
    password: newPassword,
});

/** Agency sign-up: the account, plus the agency it will own (only the name is required). */
export const AgencySignUpSchema = SignUpSchema.extend({
    agency_name: z.string().trim().min(1, { message: "Enter your agency's name" }).max(80, { message: "Use at most 80 characters" }),
    website: optionalUrl,
    support_phone: optionalPhone,
});

export const ForgotPasswordSchema = z.object({ email });

export const ResetPasswordSchema = z
    .object({ password: newPassword, confirm_password: z.string() })
    .refine((d) => d.password === d.confirm_password, { message: "Passwords don't match", path: ["confirm_password"] });

export type SignInFormValues = z.infer<typeof SignInSchema>;
export type SignUpFormValues = z.infer<typeof SignUpSchema>;
export type AgencySignUpFormValues = z.infer<typeof AgencySignUpSchema>;
export type ForgotPasswordFormValues = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof ResetPasswordSchema>;
