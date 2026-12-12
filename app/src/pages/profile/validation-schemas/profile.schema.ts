import { z } from "zod";
import { optionalPhone } from "@/pages/auth/validation-schemas/auth";

export const DELETE_CONFIRMATION_WORD = "DELETE";

export const changePasswordSchema = z
    .object({
        current_password: z.string().min(1, { message: "Enter your current password" }),
        new_password: z.string().min(8, { message: "Use at least 8 characters" }).max(128, { message: "Use at most 128 characters" }),
        confirm_password: z.string(),
    })
    .refine((d) => d.new_password === d.confirm_password, { message: "Passwords don't match", path: ["confirm_password"] })
    .refine((d) => d.new_password !== d.current_password, { message: "Choose a password you haven't used here", path: ["new_password"] });

export const accountDetailsSchema = z.object({
    display_name: z.string().trim().max(60, { message: "Use at most 60 characters" }),
    email: z.string().trim().min(1, { message: "Enter your email" }).email({ message: "Enter a valid email" }),
    phone: optionalPhone,
});

export const deleteAccountSchema = z.object({
    password: z.string().min(1, { message: "Enter your password" }),
    confirmation: z.string().refine((v) => v.trim() === DELETE_CONFIRMATION_WORD, { message: `Type ${DELETE_CONFIRMATION_WORD} to confirm` }),
});

export const offlinePackSchema = z.object({
    name: z.string().trim().min(1, { message: "Give this pack a name" }).max(80, { message: "Use at most 80 characters" }),
    include_food: z.boolean(),
});

export type AccountDetailsFormValues = z.infer<typeof accountDetailsSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type DeleteAccountFormValues = z.infer<typeof deleteAccountSchema>;
export type OfflinePackFormValues = z.infer<typeof offlinePackSchema>;
