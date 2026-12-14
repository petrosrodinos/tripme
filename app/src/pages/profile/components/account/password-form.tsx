import type { FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { PasswordInput } from "@/components/ui/password-input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ApiError } from "@/config/api/axios";
import { useChangePassword } from "@/features/users/hooks/use-users";
import { changePasswordSchema, type ChangePasswordFormValues } from "../../validation-schemas/profile.schema";

const FIELDS = [
    { name: "current_password", label: "Current password", autoComplete: "current-password", placeholder: "Your current password" },
    { name: "new_password", label: "New password", autoComplete: "new-password", placeholder: "At least 8 characters" },
    { name: "confirm_password", label: "Confirm new password", autoComplete: "new-password", placeholder: "The new password again" },
] as const;

/** New password; other devices are signed out, this one stays signed in. */
export const PasswordForm: FC<{ disabled?: boolean }> = ({ disabled }) => {
    const change = useChangePassword();
    const form = useForm<ChangePasswordFormValues>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: { current_password: "", new_password: "", confirm_password: "" },
    });

    const submit = (d: ChangePasswordFormValues) =>
        change.mutate(
            { current_password: d.current_password, new_password: d.new_password },
            {
                onSuccess: () => form.reset(),
                onError: (error) => {
                    if (error instanceof ApiError && error.code === "invalid_credentials") form.setError("current_password", { message: "Current password is incorrect" });
                },
            },
        );

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
                {FIELDS.map((f) => (
                    <FormField
                        key={f.name}
                        control={form.control}
                        name={f.name}
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>{f.label}</FormLabel>
                                <FormControl>
                                    <PasswordInput autoComplete={f.autoComplete} placeholder={f.placeholder} {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                ))}
                <Button type="submit" className="w-full sm:w-auto sm:self-start" loading={change.isPending} disabled={disabled}>
                    Update password
                </Button>
            </form>
        </Form>
    );
};
