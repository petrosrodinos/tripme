import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useForgotPassword } from "@/features/auth/hooks/use-auth";
import { Routes } from "@/routes/routes";
import { ForgotPasswordSchema, type ForgotPasswordFormValues } from "../validation-schemas/auth";
import { AuthCard } from "../components/auth-card";

export default function ForgotPasswordPage() {
    const { mutate, isPending, isSuccess } = useForgotPassword();
    const form = useForm<ForgotPasswordFormValues>({ resolver: zodResolver(ForgotPasswordSchema), defaultValues: { email: "" } });

    return (
        <AuthCard
            title="Reset your password"
            subtitle="We'll email you a link to choose a new one."
            footer={
                <Link to={Routes.auth.sign_in} className="font-medium text-primary hover:underline">
                    Back to sign in
                </Link>
            }
        >
            {isSuccess ? (
                <div className="flex flex-col items-center gap-3 py-2 text-center">
                    <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-primary">
                        <MailCheck className="size-7" />
                    </span>
                    <p className="title-sm">Check your inbox</p>
                    <p className="text-sm text-body">If an account exists for {form.getValues("email")}, a reset link is on its way. It expires in 1 hour.</p>
                </div>
            ) : (
                <Form {...form}>
                    <form onSubmit={form.handleSubmit((d) => mutate(d.email))} className="flex flex-col gap-4" noValidate>
                        <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Email</FormLabel>
                                    <FormControl>
                                        <Input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <Button type="submit" className="w-full" loading={isPending}>
                            Send reset link
                        </Button>
                    </form>
                </Form>
            )}
        </AuthCard>
    );
}
