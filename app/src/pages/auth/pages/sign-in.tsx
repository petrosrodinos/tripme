import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation } from "react-router-dom";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Button } from "@/components/ui/button";
import { useSignin } from "@/features/auth/hooks/use-auth";
import { useAppName } from "@/features/my-trips/hooks/use-apply-branding";
import { Routes, returnPathFrom } from "@/routes/routes";
import { SignInSchema, type SignInFormValues } from "../validation-schemas/auth";
import { AuthCard } from "../components/auth-card";

export default function SignInPage() {
    const { mutate, isPending } = useSignin();
    const appName = useAppName();
    const form = useForm<SignInFormValues>({ resolver: zodResolver(SignInSchema), defaultValues: { email: "", password: "" } });

    return (
        <AuthCard
            title="Welcome back"
            subtitle="Sign in to see what's around you."
            footer={
                <>
                    New to {appName}?{" "}
                    <Link to={signUpPath(useLocation().state)} state={useLocation().state} className="font-medium text-primary hover:underline">
                        Create an account
                    </Link>
                </>
            }
        >
            <Form {...form}>
                <form onSubmit={form.handleSubmit((d) => mutate(d))} className="flex flex-col gap-4" noValidate>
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
                                <div className="flex items-center justify-between">
                                    <FormLabel>Password</FormLabel>
                                    <Link to={Routes.auth.forgot_password} className="text-sm text-primary hover:underline">
                                        Forgot password?
                                    </Link>
                                </div>
                                <FormControl>
                                    <PasswordInput autoComplete="current-password" placeholder="Your password" {...field} />
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <Button type="submit" className="mt-1 w-full" loading={isPending}>
                        Sign in
                    </Button>
                </form>
            </Form>
        </AuthCard>
    );
}

/** Sign-up keeps the invite the person came from, so an invited email is filled in for them. */
const signUpPath = (state: unknown) => {
    const from = returnPathFrom(state);
    const group = /^\/join\/([^/?#]+)$/.exec(from)?.[1];
    if (group) return `${Routes.auth.sign_up}?group_invite=${group}`;
    const agency = /^\/agency-invite\/([^/?#]+)$/.exec(from)?.[1];
    if (agency) return `${Routes.auth.sign_up}?agency_invite=${agency}`;
    return Routes.auth.sign_up;
};
