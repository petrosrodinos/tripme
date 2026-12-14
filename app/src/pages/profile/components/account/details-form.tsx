import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ApiError } from "@/config/api/axios";
import { useUpdateMe } from "@/features/users/hooks/use-users";
import type { Me } from "@/features/users/interfaces/users.interfaces";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import { accountDetailsSchema, type AccountDetailsFormValues } from "../../validation-schemas/profile.schema";

const valuesOf = (me: Pick<Me, "display_name" | "email" | "phone">): AccountDetailsFormValues => ({
    display_name: me.display_name ?? "",
    email: me.email,
    phone: me.phone ?? "",
});

/** Name, sign-in email and phone, saved together; only the fields that changed are sent. */
export const DetailsForm: FC<{ me: Me; disabled?: boolean }> = ({ me, disabled }) => {
    const update = useUpdateMe();
    const form = useForm<AccountDetailsFormValues>({ resolver: zodResolver(accountDetailsSchema), defaultValues: valuesOf(me) });

    useEffect(() => form.reset(valuesOf(me)), [me.display_name, me.email, me.phone]); // eslint-disable-line react-hooks/exhaustive-deps

    const submit = (v: AccountDetailsFormValues) => {
        const dirty = form.formState.dirtyFields;
        const changes: { display_name?: string; email?: string; phone?: string | null } = {};
        if (dirty.display_name) changes.display_name = v.display_name.trim();
        if (dirty.email) changes.email = v.email.trim().toLowerCase();
        if (dirty.phone) changes.phone = v.phone || null;
        update.mutate(changes, {
            onError: (error) => {
                const code = error instanceof ApiError ? error.code : null;
                if (code === "email_taken") form.setError("email", { message: error.message });
                else if (code === "phone_taken") form.setError("phone", { message: error.message });
                else form.setError("root", { message: error.message });
            },
        });
    };

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-5" noValidate>
                <FormField
                    control={form.control}
                    name="display_name"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Name</FormLabel>
                            <FormControl>
                                <Input autoComplete="name" placeholder="How others see you" maxLength={60} {...field} />
                            </FormControl>
                            <FormDescription>Shown to the people in your travel groups.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>Email</FormLabel>
                            <FormControl>
                                <Input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" {...field} />
                            </FormControl>
                            <FormDescription>You sign in with it, and password resets are sent there.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>
                                Phone <span className="font-normal text-muted-text">(optional)</span>
                            </FormLabel>
                            <FormControl>
                                <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="tel" placeholder="Phone number" {...field} />
                            </FormControl>
                            <FormDescription>Travel companions invite you to their groups by it. Clear it to remove it.</FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />
                {form.formState.errors.root && <p className="text-sm text-destructive">{form.formState.errors.root.message}</p>}
                <Button type="submit" className="w-full sm:w-auto sm:self-start" loading={update.isPending} disabled={disabled || !form.formState.isDirty}>
                    Save changes
                </Button>
            </form>
        </Form>
    );
};
