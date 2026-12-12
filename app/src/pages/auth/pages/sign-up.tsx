import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation } from "react-router-dom";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PhoneInput } from "@/components/ui/phone-input";
import { ApiError } from "@/config/api/axios";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { useSignup } from "@/features/auth/hooks/use-auth";
import { Routes } from "@/routes/routes";
import { SignUpSchema, type SignUpFormValues } from "../validation-schemas/auth";
import { AuthCard } from "../components/auth-card";

export default function SignUpPage() {
    const location = useLocation();
    const form = useForm<SignUpFormValues>({ resolver: zodResolver(SignUpSchema), defaultValues: { display_name: "", email: "", phone: "", password: "" } });
    const { mutate, isPending } = useSignup({
        onError: (error) => {
            if (error instanceof ApiError && error.code === "phone_taken") {
                form.setError("phone", { message: error.message });
                return true;
            }
        },
    });

    return (
        <AuthCard
            title="Create your account"
            subtitle="Save places, plan routes and keep a travel journal."
            footer={
                <>
                    Already have an account?{" "}
                    <Link to={Routes.auth.sign_in} state={location.state} className="font-medium text-primary hover:underline">
                        Sign in
                    </Link>
                </>
            }
        >
            <Form {...form}>
                <form onSubmit={form.handleSubmit((d) => mutate({ ...d, display_name: d.display_name || undefined, phone: d.phone || undefined }))} className="flex flex-col gap-4" noValidate>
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
                        name="phone"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>
                                    Phone <span className="font-normal text-muted-text">(optional)</span>
                                </FormLabel>
                                <FormControl>
                                    <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="tel" placeholder="Phone number" {...field} />
                                </FormControl>
                                <FormDescription>Lets travel companions invite you to their groups.</FormDescription>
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
