import type { FC, ReactNode } from "react";
import { EllipsisVertical, Share, SquarePlus } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

interface InstallAppDialogProps {
    open: boolean;
    ios: boolean;
    onClose: () => void;
}

const Step: FC<{ n: number; children: ReactNode }> = ({ n, children }) => (
    <li className="flex items-start gap-3">
        <span className="grid size-6 flex-none place-items-center rounded-full bg-primary-soft text-[13px] font-semibold text-primary-pressed">{n}</span>
        <span className="pt-0.5 text-[15px] text-ink">{children}</span>
    </li>
);

const Icon: FC<{ children: ReactNode }> = ({ children }) => <span className="mx-0.5 inline-flex translate-y-[3px] text-primary [&_svg]:size-[18px]">{children}</span>;

/** Manual install steps where the browser has no install prompt (iOS Safari, some desktop browsers). */
export const InstallAppDialog: FC<InstallAppDialogProps> = ({ open, ios, onClose }) => (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()} closeOnOutsideClick>
        <DialogContent className="max-w-md">
            <DialogHeader>
                <DialogTitle>Install TripMe</DialogTitle>
                <DialogDescription>Add TripMe to your home screen to open it like an app — saved places and offline areas work without a connection.</DialogDescription>
            </DialogHeader>
            {ios ? (
                <ol className="flex flex-col gap-3 py-1">
                    <Step n={1}>
                        Tap
                        <Icon>
                            <Share />
                        </Icon>
                        <strong>Share</strong> in the browser toolbar.
                    </Step>
                    <Step n={2}>
                        Scroll down and choose
                        <Icon>
                            <SquarePlus />
                        </Icon>
                        <strong>Add to Home Screen</strong>.
                    </Step>
                    <Step n={3}>
                        Tap <strong>Add</strong>. TripMe appears on your home screen.
                    </Step>
                </ol>
            ) : (
                <ol className="flex flex-col gap-3 py-1">
                    <Step n={1}>
                        Open the browser menu
                        <Icon>
                            <EllipsisVertical />
                        </Icon>
                        .
                    </Step>
                    <Step n={2}>
                        Choose <strong>Install TripMe</strong>, <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </Step>
                    <Step n={3}>If you don't see it, your browser can't install web apps — try Chrome, Edge or Safari.</Step>
                </ol>
            )}
            <DialogFooter>
                <Button onClick={onClose}>Got it</Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
);
