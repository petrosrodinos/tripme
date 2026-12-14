import { useEffect, useRef, useState, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Globe, ImageUp, LogOut, Palette, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { DEFAULT_PHONE_COUNTRY, toE164 } from "@/lib/phone";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useAgency, useDeleteAgency, useRemoveStaff } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles } from "@/features/agencies/interfaces/agencies.interfaces";
import { useBranding, useLogo, useUpdateBranding } from "@/features/agency-workspace/hooks/use-workspace";
import type { AgencyBranding } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { brandingSchema, nullify, type BrandingFormValues } from "@/features/agency-workspace/validation-schemas/workspace.schema";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useAuthStore } from "@/stores/auth";
import { readableOn } from "@/lib/brand";
import { AgencyFormDialog } from "../components/agency-form-dialog";
import { DomainSetup } from "../components/domain-setup";
import { PageTitle } from "../components/page-title";
import { useConsoleAgencyId } from "../layout/console-context";

const defaults = (b?: AgencyBranding): BrandingFormValues => ({
    app_name: b?.app_name ?? "",
    brand_color: b?.brand_color ?? "",
    custom_domain: b?.custom_domain ?? "",
    website: b?.website ?? "",
    support_phone: toE164(b?.support_phone),
    review_url: b?.review_url ?? "",
});

/** White-label (spec §12.9): the name, logo and colour travellers see, a custom domain, contact and review links. */
const SettingsPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const me = useAuthStore((s) => s.user?.id);
    const agency = useAgency(agencyId);
    const branding = useBranding(agencyId);
    const update = useUpdateBranding(agencyId);
    const logo = useLogo(agencyId);
    const removeStaff = useRemoveStaff();
    const deleteAgency = useDeleteAgency();
    const [renameOpen, setRenameOpen] = useState(false);
    const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    usePageMetadata({ title: "Settings" });

    const a = agency.data!;
    const isOwner = a.role === OrgRoles.OWNER;
    const form = useForm<BrandingFormValues>({ resolver: zodResolver(brandingSchema), defaultValues: defaults(branding.data) });
    useEffect(() => {
        if (branding.data) form.reset(defaults(branding.data));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [branding.data]);

    const values = form.watch();
    const color = /^#[0-9a-fA-F]{6}$/.test(values.brand_color) ? values.brand_color : "#a9583e";

    const onSubmit = (v: BrandingFormValues) =>
        update.mutate(nullify(v), {
            onSuccess: (b) => form.reset(defaults(b)),
            onError: (e) => form.setError("root", { message: e.message }),
        });

    return (
        <>
            <PageTitle title="Settings" subtitle="Your brand on the travellers' phones, and the agency itself." />

            <section aria-label="Branding" className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
                <div>
                    <Overline className="mb-3">
                        <Palette /> Branding
                    </Overline>
                    {branding.isPending ? (
                        <Skeleton className="h-72 w-full rounded-lg" />
                    ) : (
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4 rounded-lg border border-hairline p-4 md:p-5" noValidate>
                                <fieldset disabled={!isOwner || update.isPending} className="contents">
                                    <div className="flex items-center gap-4">
                                        <div className="grid size-16 flex-none place-items-center overflow-hidden rounded-lg border border-hairline bg-surface-soft">
                                            {branding.data?.logo_url ? <img src={branding.data.logo_url} alt="Logo" className="size-full object-contain" /> : <Building2 className="size-7 text-muted-text" />}
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <input
                                                ref={fileRef}
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    e.target.value = "";
                                                    if (f) logo.mutate(f);
                                                }}
                                            />
                                            <Button type="button" variant="secondary" size="sm" onClick={() => fileRef.current?.click()} loading={logo.isPending} disabled={!isOwner}>
                                                <ImageUp /> {branding.data?.logo_url ? "Change logo" : "Upload logo"}
                                            </Button>
                                            {branding.data?.logo_url && (
                                                <Button type="button" variant="ghost" size="sm" onClick={() => logo.mutate(null)} disabled={!isOwner || logo.isPending}>
                                                    <X /> Remove
                                                </Button>
                                            )}
                                            <p className="w-full text-[13px] text-muted-text">PNG, JPEG, WebP or SVG, up to 2 MB. Square works best.</p>
                                        </div>
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField
                                            control={form.control}
                                            name="app_name"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Agency name</FormLabel>
                                                    <FormControl>
                                                        <Input maxLength={40} placeholder={a.name} {...field} />
                                                    </FormControl>
                                                    <FormDescription>The name your travellers see instead of TripMe. Empty: "{a.name}".</FormDescription>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="brand_color"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Brand colour</FormLabel>
                                                    <div className="flex gap-2">
                                                        <input
                                                            type="color"
                                                            aria-label="Pick the brand colour"
                                                            value={color}
                                                            onChange={(e) => form.setValue("brand_color", e.target.value, { shouldDirty: true, shouldValidate: true })}
                                                            className="h-11 w-12 flex-none cursor-pointer rounded-md border border-hairline bg-canvas p-1"
                                                        />
                                                        <FormControl>
                                                            <Input placeholder="#0f766e" maxLength={7} {...field} />
                                                        </FormControl>
                                                    </div>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="custom_domain"
                                            render={({ field }) => (
                                                <FormItem className="sm:col-span-2">
                                                    <FormLabel>Custom domain</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="trips.youragency.com" inputMode="url" autoCapitalize="none" {...field} />
                                                    </FormControl>
                                                    <FormDescription>A subdomain of your website, such as trips.youragency.com. Travellers opening it see your brand, even before signing in. After you save, we show the DNS records to add below and check them for you.</FormDescription>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="website"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Website</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="https://youragency.com" inputMode="url" {...field} />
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
                                                    <FormLabel>Support phone</FormLabel>
                                                    <FormControl>
                                                        <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} placeholder="Phone number" {...field} />
                                                    </FormControl>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={form.control}
                                            name="review_url"
                                            render={({ field }) => (
                                                <FormItem className="sm:col-span-2">
                                                    <FormLabel>Review link</FormLabel>
                                                    <FormControl>
                                                        <Input placeholder="https://g.page/r/…/review" inputMode="url" {...field} />
                                                    </FormControl>
                                                    <FormDescription>Asked for on every traveller's trip recap (a trip can set its own).</FormDescription>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                    {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                                    {isOwner ? (
                                        <div className="flex justify-end gap-2">
                                            <Button type="button" variant="ghost" onClick={() => form.reset(defaults(branding.data))} disabled={!form.formState.isDirty}>
                                                Discard
                                            </Button>
                                            <Button type="submit" loading={update.isPending} disabled={!form.formState.isDirty}>
                                                Save branding
                                            </Button>
                                        </div>
                                    ) : (
                                        <p className="text-[13px] text-muted-text">Only owners change the branding.</p>
                                    )}
                                </fieldset>
                            </form>
                        </Form>
                    )}
                </div>

                <div>
                    <Overline className="mb-3">Preview</Overline>
                    <div className="overflow-hidden rounded-[28px] border-[6px] border-ink/80 bg-canvas shadow-lg">
                        <div className="flex items-center gap-2.5 px-4 py-3" style={{ background: color, color: readableOn(color) }}>
                            {branding.data?.logo_url ? <img src={branding.data.logo_url} alt="" className="size-8 rounded-md bg-white/90 object-contain p-0.5" /> : <Building2 className="size-6" />}
                            <span className="truncate font-semibold">{values.app_name || a.name}</span>
                        </div>
                        <div className="flex flex-col gap-2 p-4">
                            <div className="text-[13px] font-semibold uppercase tracking-wide text-muted-text">Today</div>
                            <div className="rounded-lg bg-surface-soft p-3">
                                <div className="text-[13px]" style={{ color }}>
                                    09:00 · Meeting point
                                </div>
                                <div className="font-semibold">Harbour, by the lighthouse</div>
                            </div>
                            <button type="button" className="h-10 rounded-full text-sm font-semibold" style={{ background: color, color: readableOn(color) }}>
                                Ask your guide
                            </button>
                        </div>
                    </div>
                </div>
            </section>

            {branding.data?.custom_domain && (
                <section aria-label="Custom domain" className="mt-10">
                    <Overline className="mb-3">
                        <Globe /> Custom domain
                    </Overline>
                    <DomainSetup agencyId={agencyId} canCheck={isOwner} />
                </section>
            )}

            <section aria-label="Agency" className="mt-10">
                <Overline className="mb-3">
                    <Building2 /> Agency
                </Overline>
                <div className="flex flex-wrap gap-2 rounded-lg border border-hairline p-4">
                    {isOwner && (
                        <Button variant="secondary" onClick={() => setRenameOpen(true)}>
                            <Pencil /> Rename agency
                        </Button>
                    )}
                    <Button variant="secondary" onClick={() => setConfirm("leave")}>
                        <LogOut /> Leave agency
                    </Button>
                    {isOwner && (
                        <Button variant="destructive-outline" onClick={() => setConfirm("delete")}>
                            <Trash2 /> Delete agency
                        </Button>
                    )}
                </div>
            </section>

            <AgencyFormDialog open={renameOpen} onOpenChange={setRenameOpen} agency={a} />
            <ConfirmationDialog
                isOpen={confirm === "leave"}
                onClose={() => setConfirm(null)}
                title={`Leave ${a.name}?`}
                description="You lose access to its trips and leave the groups you lead. An owner can add you again."
                confirmText="Leave"
                variant="destructive"
                isLoading={removeStaff.isPending}
                onConfirm={() => me && removeStaff.mutate({ id: a.id, userId: me })}
            />
            <ConfirmationDialog
                isOpen={confirm === "delete"}
                onClose={() => setConfirm(null)}
                title={`Delete ${a.name}?`}
                description="All its trips, groups, customers and notes are deleted, and travellers stop sharing their location through them. This can't be undone."
                confirmText="Delete agency"
                variant="destructive"
                isLoading={deleteAgency.isPending}
                onConfirm={() => deleteAgency.mutate(a.id)}
            />
        </>
    );
};

export default SettingsPage;
