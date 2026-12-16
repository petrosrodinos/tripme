import { useEffect, useRef, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Building2, Info, Users } from "lucide-react";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { PhoneInput } from "@/components/ui/phone-input";
import { ApiError } from "@/config/api/axios";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { getAgencyStoreState } from "@/stores/agency";
import { useSignup } from "@/features/auth/hooks/use-auth";
import { useAppName } from "@/features/my-trips/hooks/use-apply-branding";
import { AGENCIES_KEY, useAgencyInvitePreview } from "@/features/agencies/hooks/use-agencies";
import { createAgency } from "@/features/agencies/services/agencies.services";
import { updateBranding } from "@/features/agency-workspace/services/workspace.services";
import { usePublicInvitePreview } from "@/features/groups/hooks/use-groups";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { Routes } from "@/routes/routes";
import { AgencySignUpSchema, SignUpSchema, type AgencySignUpFormValues } from "../validation-schemas/auth";
import { AuthCard } from "../components/auth-card";

export default function SignUpPage() {
    const location = useLocation();
    const navigate = useNavigate();
    // Invite links: an agency staff invite (signing up joins the agency) or a group invite (back to the
    // join page afterwards). An invited email is filled in and locked.
    const [params] = useSearchParams();
    const appName = useAppName();
    const inviteToken = params.get("agency_invite");
    const groupToken = params.get("group_invite");
    const invite = useAgencyInvitePreview(inviteToken);
    const groupPreview = usePublicInvitePreview(groupToken);
    const staffInvite = invite.data ?? null;
    const groupInvite = groupPreview.data ?? null;
    const lockedEmail = staffInvite?.email ?? groupInvite?.email ?? null;
    const lockedPhone = groupInvite?.phone ?? null;
    const target = staffInvite ? Routes.console.root : groupInvite && groupToken ? Routes.join(groupToken) : null;
    const loading = (!!inviteToken && invite.isPending) || (!!groupToken && groupPreview.isPending);
    const inviteError = (inviteToken && invite.isError ? invite.error : null) ?? (groupToken && groupPreview.isError ? groupPreview.error : null);
    // Plain sign-ups choose between a traveller account and an agency one (which has a second step for the
    // agency's details); invite links are always traveller or staff accounts.
    const invited = !!inviteToken || !!groupToken;
    const [kind, setKind] = useState<"traveller" | "agency">("traveller");
    const [step, setStep] = useState<1 | 2>(1);
    const agencyMode = kind === "agency" && !invited;
    const agencyRef = useRef<AgencySignUpFormValues | null>(null);
    const qc = useQueryClient();
    const form = useForm<AgencySignUpFormValues>({
        // Only the agency form validates the agency's fields.
        resolver: (agencyMode ? zodResolver(AgencySignUpSchema) : zodResolver(SignUpSchema)) as Resolver<AgencySignUpFormValues>,
        defaultValues: { display_name: "", email: "", phone: "", password: "", agency_name: "", website: "", support_phone: "" },
    });
    const switchKind = (k: "traveller" | "agency") => {
        setKind(k);
        setStep(1);
    };
    useEffect(() => {
        if (lockedEmail) form.setValue("email", lockedEmail, { shouldValidate: form.formState.isSubmitted });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lockedEmail]);
    useEffect(() => {
        if (lockedPhone) form.setValue("phone", lockedPhone, { shouldValidate: form.formState.isSubmitted });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lockedPhone]);
    // Once the account exists the signed-out guard redirects to `state.from` straight away; point it where
    // this sign-up should end up so it doesn't race the redirect below.
    useEffect(() => {
        if (target && (location.state as { from?: unknown } | null)?.from !== target) navigate(location.pathname + location.search, { replace: true, state: { from: target } });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [target]);
    const { mutate, isPending } = useSignup({
        redirectTo: target ?? (agencyMode ? Routes.console.root : undefined),
        // The account is signed in by now: start its agency. If that fails the account still works, and the console offers to create it.
        afterSignup: async () => {
            const a = agencyRef.current;
            if (!a) return;
            try {
                const agency = await createAgency(a.agency_name);
                if (a.website || a.support_phone) await updateBranding(agency.id, { website: a.website || null, support_phone: a.support_phone || null });
                await qc.refetchQueries({ queryKey: AGENCIES_KEY, exact: true });
                getAgencyStoreState().setActiveAgencyId(agency.id);
            } catch (e) {
                toast({ title: "Your account is ready, but the agency wasn't created", description: `${e instanceof Error ? e.message : "Something went wrong."} Create it from the console.`, variant: "error" });
            }
        },
        onError: (error) => {
            // Account problems are fixed on the first step.
            if (agencyMode && error instanceof ApiError && (error.code === "email_taken" || error.code === "phone_taken")) setStep(1);
            if (lockedEmail && error instanceof ApiError && error.code === "email_taken") {
                form.setError("email", { message: `You already have an account with this email. Sign in to ${staffInvite ? "accept the invite" : "join"}.` });
                return true;
            }
            if (error instanceof ApiError && error.code === "phone_taken") {
                form.setError("phone", { message: lockedPhone ? "This number already has a TripMe account. Sign in with it to join." : error.message });
                return true;
            }
        },
    });

    return (
        <AuthCard
            title={staffInvite ? `Join ${staffInvite.organization_name}` : groupInvite ? `Join ${groupInvite.group.name}` : agencyMode ? (step === 1 ? "Create your agency account" : "About your agency") : "Create your account"}
            subtitle={
                staffInvite ? `Create your ${appName} account to join the team.` : groupInvite
                      ? `Create your ${appName} account, then join the group.`
                      : agencyMode
                        ? step === 1
                            ? "Step 1 of 2: your login. Next, your agency's details."
                            : "Step 2 of 2: how travellers will know you. You can change all of this later in Settings."
                        : "Save places, plan routes and keep a travel journal."
            }
            footer={
                <>
                    Already have an account?{" "}
                    <Link to={Routes.auth.sign_in} state={inviteToken ? { from: Routes.agency.invite(inviteToken) } : groupToken ? { from: Routes.join(groupToken) } : location.state} className="font-medium text-primary hover:underline">
                        Sign in
                    </Link>
                </>
            }
        >
            {!invited && (
                <Tabs value={kind} onValueChange={(v) => switchKind(v as "traveller" | "agency")} className="mb-4">
                    <TabsList className="grid h-10 w-full grid-cols-2">
                        <TabsTrigger value="traveller">
                            <Users className="mr-1.5 size-4" /> Traveller
                        </TabsTrigger>
                        <TabsTrigger value="agency">
                            <Building2 className="mr-1.5 size-4" /> Agency
                        </TabsTrigger>
                    </TabsList>
                </Tabs>
            )}
            {staffInvite && (
                <div className="mb-4 flex items-start gap-3 rounded-lg bg-primary-soft/50 p-3 text-[14px]">
                    <Building2 className="mt-0.5 size-5 flex-none text-primary" />
                    <span>
                        {staffInvite.invited_by ? `${staffInvite.invited_by} invited you` : "You're invited"} to <span className="font-semibold">{staffInvite.organization_name}</span> as{" "}
                        {getOrgRoleLabel(staffInvite.role).toLowerCase()}. You'll be on the team as soon as your account is created.
                    </span>
                </div>
            )}
            {groupInvite && (
                <div className="mb-4 flex items-start gap-3 rounded-lg bg-primary-soft/50 p-3 text-[14px]">
                    <Users className="mt-0.5 size-5 flex-none text-primary" />
                    <span>
                        {groupInvite.trip ? (
                            <>
                                {groupInvite.trip.organization_name} invited you to <span className="font-semibold">{groupInvite.group.name}</span> for {groupInvite.trip.name}.
                            </>
                        ) : (
                            <>
                                {groupInvite.invited_by ?? "Someone"} invited you to <span className="font-semibold">{groupInvite.group.name}</span>.
                            </>
                        )}{" "}
                        Once your account is created you can join straight away.
                    </span>
                </div>
            )}
            {inviteError && (
                <div className="mb-4 flex items-start gap-3 rounded-lg bg-surface-card p-3 text-[14px] text-muted-text">
                    <Info className="mt-0.5 size-5 flex-none" />
                    <span>{inviteError.message} You can still create an account.</span>
                </div>
            )}
            {groupInvite?.existing_account && groupToken && (
                <div className="mb-4 flex flex-col gap-3 rounded-lg bg-surface-card p-3 text-[14px]">
                    <span>
                        {groupInvite.existing_account.matched_on === "email"
                            ? `There's already a TripMe account with ${groupInvite.email ?? "this email"}. Sign in to join the group.`
                            : `The number ${groupInvite.phone} is already used by a TripMe account (${groupInvite.existing_account.hint}). Sign in to that account to join the group.`}
                    </span>
                    <Button asChild>
                        <Link to={Routes.auth.sign_in} state={{ from: Routes.join(groupToken) }}>
                            Sign in to join
                        </Link>
                    </Button>
                </div>
            )}
            {loading ? (
                <div className="flex flex-col gap-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-11 w-full" />
                    ))}
                </div>
            ) : groupInvite?.existing_account ? null : (
            <Form {...form}>
                <form
                    onSubmit={
                        agencyMode && step === 1
                            ? async (e) => {
                                  e.preventDefault();
                                  if (await form.trigger(["display_name", "email", "phone", "password"])) setStep(2);
                              }
                            : form.handleSubmit((d) => {
                        agencyRef.current = agencyMode ? d : null;
                        mutate({
                            password: d.password,
                            // The invited address, whatever the field holds.
                            email: lockedEmail ?? d.email,
                            display_name: d.display_name || undefined,
                            phone: lockedPhone ?? d.phone,
                            agency_invite: staffInvite ? inviteToken! : undefined,
                        });
                    })
                    }
                    className="flex flex-col gap-4"
                    noValidate
                >
                    {(!agencyMode || step === 1) && (
                    <>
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
                                    <Input type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" {...field} disabled={!!lockedEmail} />
                                </FormControl>
                                {lockedEmail && <FormDescription>The address {staffInvite?.organization_name ?? groupInvite?.trip?.organization_name ?? "you were"} invited.</FormDescription>}
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    <FormField
                        control={form.control}
                        name="phone"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>Phone</FormLabel>
                                <FormControl>
                                    <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="tel" placeholder="Phone number" {...field} disabled={!!lockedPhone} />
                                </FormControl>
                                <FormDescription>{lockedPhone ? "The number you were invited with." : "Travel companions invite you to their groups by it, and your guides can reach you on it."}</FormDescription>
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
                                    <PasswordInput autoComplete="new-password" placeholder="At least 8 characters" {...field} />
                                </FormControl>
                                <FormDescription>At least 8 characters.</FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                    </>
                    )}
                    {agencyMode && step === 2 && (
                        <>
                            <FormField
                                control={form.control}
                                name="agency_name"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Agency name</FormLabel>
                                        <FormControl>
                                            <Input autoComplete="organization" placeholder="e.g. Aegean Tours" autoFocus {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="website"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>
                                            Website <span className="font-normal text-muted-text">(optional)</span>
                                        </FormLabel>
                                        <FormControl>
                                            <Input type="url" autoComplete="url" inputMode="url" placeholder="https://youragency.com" {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={form.control}
                                name="support_phone"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>
                                            Support phone <span className="font-normal text-muted-text">(optional)</span>
                                        </FormLabel>
                                        <FormControl>
                                            <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="off" placeholder="Phone number" {...field} />
                                        </FormControl>
                                        <FormDescription>Travellers on your trips can call it from the app.</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        </>
                    )}
                    {agencyMode && step === 2 ? (
                        <div className="mt-1 flex gap-2">
                            <Button type="button" variant="secondary" onClick={() => setStep(1)} disabled={isPending}>
                                Back
                            </Button>
                            <Button type="submit" className="flex-1" loading={isPending}>
                                Create account and agency
                            </Button>
                        </div>
                    ) : (
                        <Button type="submit" className="mt-1 w-full" loading={isPending}>
                            {agencyMode ? "Continue" : "Create account"}
                        </Button>
                    )}
                    <p className="caption text-center text-muted-text">
                        By continuing you agree to how we handle your data —{" "}
                        <Link to={Routes.privacy} className="underline">
                            privacy
                        </Link>
                        .
                    </p>
                </form>
            </Form>
            )}
        </AuthCard>
    );
}
