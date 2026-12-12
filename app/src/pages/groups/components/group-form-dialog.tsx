import { useEffect, type FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useCreateGroup, useRenameGroup } from "@/features/groups/hooks/use-groups";
import type { GroupDetail } from "@/features/groups/interfaces/groups.interfaces";

const NAME_MAX = 60;
const schema = z.object({ name: z.string().trim().min(1, { message: "Give the group a name" }).max(NAME_MAX, { message: `Use at most ${NAME_MAX} characters` }) });
type Values = z.infer<typeof schema>;

interface GroupFormDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Rename this group; omitted to create one. */
    group?: { id: string; name: string } | null;
    onCreated?: (group: GroupDetail) => void;
}

export const GroupFormDialog: FC<GroupFormDialogProps> = ({ open, onOpenChange, group, onCreated }) => {
    const create = useCreateGroup();
    const rename = useRenameGroup();
    const pending = create.isPending || rename.isPending;
    const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: group?.name ?? "" } });

    useEffect(() => {
        if (open) form.reset({ name: group?.name ?? "" });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, group?.id]);

    const onSubmit = ({ name }: Values) => {
        if (group) rename.mutate({ id: group.id, name: name.trim() }, { onSuccess: () => onOpenChange(false) });
        else
            create.mutate(name.trim(), {
                onSuccess: (created) => {
                    onOpenChange(false);
                    onCreated?.(created);
                },
            });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{group ? "Rename group" : "New group"}</DialogTitle>
                    {!group && <DialogDescription>A group for the people you travel with. Invite them next, then each of you chooses whether to share your location.</DialogDescription>}
                </DialogHeader>
                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
                        <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Name</FormLabel>
                                    <FormControl>
                                        <Input autoFocus maxLength={NAME_MAX} placeholder="e.g. Lisbon with friends" {...field} />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                        <DialogFooter className="gap-2">
                            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                                Cancel
                            </Button>
                            <Button type="submit" loading={pending}>
                                {group ? "Save" : "Create group"}
                            </Button>
                        </DialogFooter>
                    </form>
                </Form>
            </DialogContent>
        </Dialog>
    );
};
