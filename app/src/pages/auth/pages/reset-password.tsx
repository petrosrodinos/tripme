import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useSearchParams } from "react-router-dom";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { useResetPassword } from "@/features/auth/hooks/use-auth";
import { Routes } from "@/routes/routes";
import { ResetPasswordSchema, type ResetPasswordFormValues } from "../validation-schemas/auth";
import { AuthCard } from "../components/auth-card";

export default function ResetPasswordPage() {
    const [params] = useSearchParams();
    const token = params.get("token") ?? "";
    const { mutate, isPending } = useResetPassword();
    const form = useForm<ResetPasswordFormValues>({ resolver: zodResolver(ResetPasswordSchema), defaultValues: { password: "", confirm_password: "" } });

    if (!token) {
        return (
            <AuthCard title="Link not valid" subtitle="This reset link is missing its token. Request a new one." footer={<Link to={Routes.auth.forgot_password} className="font-medium text-primary hover:underline">Request a new link</Link>}>
                <p className="text-sm text-body">Reset links can be used once and expire after 1 hour.</p>
            </AuthCard>
        );
    }

    return (
        <AuthCard title="Choose a new password" subtitle="You'll be signed out on your other devices.">
            <Form {...form}>
                <form onSubmit={form.handleSubmit((d) => mutate({ token, password: d.password }))} className="flex flex-col gap-4" noValidate>
                    <FormField
                        control={form.control}
                        name="password"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>New password</FormLabel>
                                <FormControl>
                                    <PasswordInput autoComplete="new-password" placeholder="At least 8 characters" {...field} />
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
                                <FormLabel>Confirm password</FormLabel>
                                <FormControl>
                                    <PasswordInput autoComplete="new-password" placeholder="The new password again" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="submit" className="w-full" loading={isPending}>
                        Update password
                    </Button>
                </form>
            </Form>
        </AuthCard>
    );
}
