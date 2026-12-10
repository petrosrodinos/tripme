import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useChangePassword } from "@/features/users/hooks/use-users";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useOnline } from "@/hooks/use-online";
import { Routes } from "@/routes/routes";
import { PanelHeader } from "../components/panel-header";
import { changePasswordSchema, type ChangePasswordFormValues } from "../validation-schemas/profile.schema";

/** Change password; other devices are signed out, this one stays signed in. */
export default function ChangePasswordPage() {
    usePageMetadata({ title: "Change password" });
    useSheetSnap("page");
    const navigate = useNavigate();
    const online = useOnline();
    const change = useChangePassword();
    const form = useForm<ChangePasswordFormValues>({
        resolver: zodResolver(changePasswordSchema),
        defaultValues: { current_password: "", new_password: "", confirm_password: "" },
    });

    const submit = (d: ChangePasswordFormValues) =>
        change.mutate(
            { current_password: d.current_password, new_password: d.new_password },
            {
                onSuccess: () => {
                    form.reset();
                    navigate(Routes.profile.root);
                },
            },
        );

    return (
        <>
            <PanelHeader title="Change password" subtitle="You'll stay signed in here; your other devices will be signed out." />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(submit)} className="mt-2 flex max-w-md flex-col gap-4" noValidate>
                        <FormField
                            control={form.control}
                            name="current_password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Current password</FormLabel>
                                    <FormControl>
                                        <PasswordInput autoComplete="current-password" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="new_password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>New password</FormLabel>
                                    <FormControl>
                                        <PasswordInput autoComplete="new-password" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <FormField
                            control={form.control}
                            name="confirm_password"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Confirm new password</FormLabel>
                                    <FormControl>
                                        <PasswordInput autoComplete="new-password" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <Button type="submit" className="mt-2 w-full sm:w-auto sm:self-start" loading={change.isPending} disabled={!online}>
                            Update password
                        </Button>
                        {!online && <p className="text-[13px] text-muted-text">You're offline — reconnect to change your password.</p>}
                    </form>
                </Form>
            </div>
        </>
    );
}
