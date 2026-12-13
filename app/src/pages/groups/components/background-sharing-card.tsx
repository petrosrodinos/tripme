import { useState, type FC } from "react";
import { Navigation } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { isNative, nativePlatform } from "@/features/native/platform";
import { openLocationSettings } from "@/features/native/background-location";
import { useAppName } from "@/features/my-trips/hooks/use-apply-branding";
import { useNativeStore } from "@/stores/native";

/**
 * Native apps only (spec §12.3): keep sharing with my groups while the app is closed. Off by default;
 * the explanation comes before the OS asks for "Always" location. One tap turns it off.
 */
export const BackgroundSharingCard: FC<{ sharing: boolean }> = ({ sharing }) => {
    const on = useNativeStore((s) => s.backgroundSharing);
    const stopped = useNativeStore((s) => s.stoppedReason);
    const set = useNativeStore((s) => s.setBackgroundSharing);
    const appName = useAppName();
    const [explain, setExplain] = useState(false);
    if (!isNative() || !sharing) return null;
    const ios = nativePlatform() === "ios";

    return (
        <div className="mt-2 flex items-start gap-3 rounded-lg border border-hairline p-3.5">
            <Navigation className={on ? "mt-0.5 size-5 flex-none text-success" : "mt-0.5 size-5 flex-none text-muted-text"} />
            <label htmlFor="background-share" className="min-w-0 flex-1 cursor-pointer">
                <span className="block font-medium">Keep sharing when the app is closed</span>
                <span className="block text-[13px] text-muted-text">
                    {on
                        ? ios
                            ? "On: the blue location indicator shows while it runs. It stops when sharing or the trip ends."
                            : "On: a notification shows while it runs. It stops when sharing or the trip ends."
                        : stopped === "denied"
                          ? "Location access was refused. "
                          : "So your guide knows where you are even with your phone in your pocket."}
                    {!on && stopped === "denied" && (
                        <button type="button" className="font-medium text-primary hover:underline" onClick={() => void openLocationSettings()}>
                            Open settings
                        </button>
                    )}
                </span>
            </label>
            <Switch id="background-share" checked={on} onCheckedChange={(v) => (v ? setExplain(true) : set(false))} />
            <ConfirmationDialog
                isOpen={explain}
                onClose={() => setExplain(false)}
                onConfirm={() => {
                    setExplain(false);
                    set(true);
                }}
                icon={<Navigation className="size-5" />}
                title="Share while the app is closed?"
                description={`${appName} keeps sending your position to the groups you share with, also with the screen off, until you turn this off or sharing ends. Only your latest position is kept. Next, ${ios ? 'allow location "Always" (iOS may ask later)' : 'allow location access, then "Allow all the time" if asked'}.`}
                confirmText="Turn on"
                cancelText="Not now"
            />
        </div>
    );
};
