import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link } from "react-router-dom";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { useSignup } from "@/features/auth/hooks/use-auth";
import { Routes } from "@/routes/routes";
import { SignUpSchema, type SignUpFormValues } from "../validation-schemas/auth";
import { AuthCard } from "../components/auth-card";

export default function SignUpPage() {
    const { mutate, isPending } = useSignup();
    const form = useForm<SignUpFormValues>({ resolver: zodResolver(SignUpSchema), defaultValues: { display_name: "", email: "", password: "" } });

    return (
        <AuthCard
            title="Create your account"
            subtitle="Save places, plan routes and keep a travel journal."
            footer={
                <>
                    Already have an account?{" "}
                    <Link to={Routes.auth.sign_in} className="font-medium text-primary hover:underline">
                        Sign in
                    </Link>
                </>
            }
        >
            <Form {...form}>
                <form onSubmit={form.handleSubmit((d) => mutate({ ...d, display_name: d.display_name || undefined }))} className="flex flex-col gap-4" noValidate>
                    <FormField
                        control={form.control}
                        name="display_name"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Name <span className="font-normal text-muted-text">(optional)</span></FormLabel>
                                <FormControl>
                                    <Input autoComplete="nickname" placeholder="What should we call you?" {...field} />
                                </FormControl>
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
                                    <Input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="password"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Password</FormLabel>
                                <FormControl>
                                    <PasswordInput autoComplete="new-password" {...field} />
                                </FormControl>
                                <FormDescription>At least 8 characters.</FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="submit" className="mt-1 w-full" loading={isPending}>
                        Create account
                    </Button>
                    <p className="caption text-center text-muted-text">
                        By continuing you agree to how we handle your data —{" "}
                        <Link to={Routes.privacy} className="underline">
                            privacy
                        </Link>
                        .
                    </p>
                </form>
            </Form>
        </AuthCard>
    );
}
