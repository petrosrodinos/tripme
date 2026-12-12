import { useEffect, useState, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { isValidPhoneNumber } from "react-phone-number-input";
import { CheckCircle2, Copy, Link2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useCreateInvite } from "@/features/groups/hooks/use-groups";
import type { CreateInviteResult } from "@/features/groups/interfaces/groups.interfaces";
import { DEFAULT_PHONE_COUNTRY, focusPhoneField } from "@/lib/phone";
import { copyInviteLink, shareInviteLink } from "../utils/share";

const schema = z.object({
    phone: z
        .string()
        .trim()
        .min(1, { message: "Enter their phone number" })
        .refine((v) => isValidPhoneNumber(v), { message: "Enter a valid phone number" }),
});
type Values = z.infer<typeof schema>;

interface InviteDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    group: { id: string; name: string };
}

/**
 * Invite by phone. A TripMe user with that number gets the invite in the app; otherwise the
 * inviter sends the join link themselves (share sheet / copy). The link works in both cases.
 */
export const InviteDialog: FC<InviteDialogProps> = ({ open, onOpenChange, group }) => {
    const invite = useCreateInvite();
    const [result, setResult] = useState<CreateInviteResult | null>(null);
    const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { phone: "" } });

    useEffect(() => {
        if (open) {
            form.reset({ phone: "" });
            setResult(null);
            invite.reset();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const onSubmit = ({ phone }: Values) =>
        invite.mutate({ id: group.id, input: { phone } }, { onSuccess: setResult, onError: (error) => form.setError("phone", { message: error.message }) });

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md" onOpenAutoFocus={focusPhoneField}>
                {!result ? (
                    <>
                        <DialogHeader>
                            <DialogTitle>Invite to {group.name}</DialogTitle>
                            <DialogDescription>Enter their phone number. If they're on TripMe they'll get the invite in the app; if not, you'll get a link to send them.</DialogDescription>
                        </DialogHeader>
                        <Form {...form}>
                            <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                                <FormField
                                    control={form.control}
                                    name="phone"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Phone</FormLabel>
                                            <FormControl>
                                                <PhoneInput defaultCountry={DEFAULT_PHONE_COUNTRY} autoComplete="tel" placeholder="Phone number" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <DialogFooter className="gap-2">
                                    <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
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
                                {result.delivered === "in_app" ? <CheckCircle2 className="size-5 text-success" /> : <Link2 className="size-5 text-primary" />}
                                {result.delivered === "in_app" ? "Invite sent" : "Send them the link"}
                            </DialogTitle>
                            <DialogDescription>
                                {result.delivered === "in_app"
                                    ? `${result.invite.phone} is on TripMe — they'll find the invite in their Groups tab. You can also send the link directly.`
                                    : `Nobody on TripMe uses ${result.invite.phone} yet. Send them this link: they can join after signing up. It works once and expires in 7 days.`}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="truncate rounded-md bg-surface-soft px-3 py-2.5 font-mono text-[13px] text-muted-text">{result.share_url}</div>
                        <DialogFooter className="gap-2">
                            <Button type="button" variant="secondary" onClick={() => void copyInviteLink(result.share_url)}>
                                <Copy /> Copy link
                            </Button>
                            <Button type="button" onClick={() => void shareInviteLink(result.share_url, group.name)}>
                                <Share2 /> Share link
                            </Button>
                        </DialogFooter>
                        <Button type="button" variant="ghost" className="-mt-2 w-full" onClick={() => setResult(null)}>
                            Invite someone else
                        </Button>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
};
