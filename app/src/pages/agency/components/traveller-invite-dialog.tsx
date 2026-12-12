import { useEffect, useState, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Copy, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { useCreateInvite } from "@/features/groups/hooks/use-groups";
import type { CreateInviteResult } from "@/features/groups/interfaces/groups.interfaces";
import { travellerInviteSchema, type TravellerInviteFormValues } from "@/features/agencies/validation-schemas/agencies.schema";
import { DEFAULT_PHONE_COUNTRY } from "@/lib/phone";
import { copyInviteLink } from "@/pages/groups/utils/share";

interface TravellerInviteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    group: { id: string; name: string };
}

const DEFAULTS: TravellerInviteFormValues = { name: "", phone: "", email: "" };

/**
 * Invite one traveller by phone and/or email. A TripMe user gets it in the app; an email gets the
 * join link; either way the agency can copy the link to send it themselves.
 */
export const TravellerInviteDialog: FC<TravellerInviteDialogProps> = ({ open, onOpenChange, group }) => {
    const invite = useCreateInvite();
    const [result, setResult] = useState<CreateInviteResult | null>(null);
    const form = useForm<TravellerInviteFormValues>({ resolver: zodResolver(travellerInviteSchema), defaultValues: DEFAULTS });

    useEffect(() => {
        if (open) {
            form.reset(DEFAULTS);
            setResult(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const { requestClose, dialogProps } = useUnsavedChangesGuard({ isDirty: !result && form.formState.isDirty, disabled: invite.isPending, onClose: () => onOpenChange(false) });

    const onSubmit = ({ name, phone, email }: TravellerInviteFormValues) =>
        invite.mutate(
            { id: group.id, input: { name: name || undefined, phone: phone || undefined, email: email || undefined } },
            { onSuccess: setResult, onError: (error) => form.setError("root", { message: error.message }) },
        );

    const again = () => {
        form.reset(DEFAULTS);
        setResult(null);
    };

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : requestClose())}>
                <DialogContent className="sm:max-w-md">
                    {!result ? (
                        <>
                            <DialogHeader>
                                <DialogTitle>Invite a traveller to {group.name}</DialogTitle>
                                <DialogDescription>Enter a phone number, an email, or both. We'll send the join link by email; TripMe users also get it in the app.</DialogDescription>
                            </DialogHeader>
                            <Form {...form}>
                                <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                                    <FormField
                                        control={form.control}
                                        name="name"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Name (optional)</FormLabel>
                                                <FormControl>
                                                    <Input autoFocus maxLength={80} autoComplete="off" placeholder="e.g. Maria Papadopoulou" {...field} />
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
                                                <FormLabel>Phone</FormLabel>
                                                <FormControl>
                                                    <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="off" placeholder="Phone number" {...field} />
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
                                                    <Input type="email" autoComplete="off" placeholder="traveller@example.com" {...field} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    {form.formState.errors.root && <p className="text-[13px] text-error">{form.formState.errors.root.message}</p>}
                                    <DialogFooter className="gap-2">
                                        <Button type="button" variant="secondary" onClick={requestClose} disabled={invite.isPending}>
                                            Cancel
                                        </Button>
                                        <Button type="submit" loading={invite.isPending}>
                                            Send invite
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </Form>
                        </>
                    ) : (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    <CheckCircle2 className="size-5 text-success" /> Invite sent
                                </DialogTitle>
                                <DialogDescription>
                                    {[
                                        result.delivered === "in_app" ? "They're on TripMe and will find it in the app." : null,
                                        result.email_sent ? `We're emailing the join link to ${result.invite.email}.` : null,
                                        result.delivered !== "in_app" && !result.email_sent ? "They aren't on TripMe yet: send them this link." : null,
                                        "The link works once.",
                                    ]
                                        .filter(Boolean)
                                        .join(" ")}
                                </DialogDescription>
                            </DialogHeader>
                            <div className="truncate rounded-md bg-surface-soft px-3 py-2.5 font-mono text-[13px] text-muted-text">{result.share_url}</div>
                            <DialogFooter className="gap-2">
                                <Button type="button" variant="secondary" onClick={() => void copyInviteLink(result.share_url)}>
                                    <Copy /> Copy link
                                </Button>
                                <Button type="button" onClick={again}>
                                    <Mail /> Invite another
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>
            <UnsavedChangesDialog {...dialogProps} />
        </>
    );
};
