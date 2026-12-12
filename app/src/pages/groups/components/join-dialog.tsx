import { useEffect, useState, type FC } from "react";
import { MapPin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface JoinDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    groupName: string;
    invitedBy: string | null;
    memberCount: number;
    pending?: boolean;
    onJoin: (sharing: boolean) => void;
}

/** Confirms joining a group; sharing your location is an explicit choice, off by default. */
export const JoinDialog: FC<JoinDialogProps> = ({ open, onOpenChange, groupName, invitedBy, memberCount, pending, onJoin }) => {
    const [sharing, setSharing] = useState(false);
    useEffect(() => {
        if (open) setSharing(false);
    }, [open]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Join {groupName}?</DialogTitle>
                    <DialogDescription>
                        {invitedBy ? `${invitedBy} invited you. ` : ""}
                        <Users className="mr-1 inline size-4 align-[-3px]" />
                        {memberCount} member{memberCount === 1 ? "" : "s"}
                    </DialogDescription>
                </DialogHeader>
                <JoinSharingChoice id="join-share" checked={sharing} onCheckedChange={setSharing} />
                <DialogFooter className="gap-2">
                    <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                        Not now
                    </Button>
                    <Button type="button" loading={pending} onClick={() => onJoin(sharing)}>
                        Join group
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

/** The "share my location" choice shown when joining (dialog and join-link page). */
export const JoinSharingChoice: FC<{ id: string; checked: boolean; onCheckedChange: (v: boolean) => void }> = ({ id, checked, onCheckedChange }) => (
    <div className="flex items-start gap-3 rounded-lg border border-hairline p-3.5">
        <MapPin className="mt-0.5 size-5 flex-none text-muted-text" />
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
            <span className="block font-medium">Share my location with this group</span>
            <span className="block text-[13px] text-muted-text">Members see where you are while TripMe is open. You can turn this off at any time.</span>
        </label>
        <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
);
