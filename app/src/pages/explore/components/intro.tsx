import { useState, type FC } from "react";
import { Hand, Heart, LocateFixed, Route, ShieldCheck, Smartphone } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { requestLocation } from "@/hooks/use-location-tracking";
import { LocationPermissions, useLocationStore } from "@/stores/location";
import { useUpdatePreferences } from "@/features/users/hooks/use-users";
import { cn } from "@/lib/utils";

/**
 * Short, skippable 3-step intro (§3.1): location permission (asked only from here, never on first
 * paint), favorites, routes. Full screen on phones, a centred card on larger screens.
 */
export const Intro: FC<{ onDone: () => void }> = ({ onDone }) => {
    const [step, setStep] = useState(0);
    const [asking, setAsking] = useState(false);
    const setPermission = useLocationStore((s) => s.setPermission);
    const updatePrefs = useUpdatePreferences({ silent: true });

    const finish = () => {
        updatePrefs.mutate({ intro_completed: true });
        onDone();
    };
    const skipLocation = () => {
        if (useLocationStore.getState().permission === LocationPermissions.UNKNOWN) setPermission(LocationPermissions.DISMISSED);
    };

    return (
        <DialogPrimitive.Root open onOpenChange={(o) => !o && (skipLocation(), finish())}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40" />
                <DialogPrimitive.Content
                    onInteractOutside={(e) => e.preventDefault()}
                    className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-canvas px-6 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(16px+env(safe-area-inset-top))] text-ink sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90dvh] sm:w-[440px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[20px] sm:p-7 sm:shadow-dialog"
                >
                    <div className="flex items-center justify-between">
                        <Logo size={28} withWordmark />
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                                skipLocation();
                                finish();
                            }}
                        >
                            Skip
                        </Button>
                    </div>

                    {step === 0 && (
                        <>
                            <svg viewBox="0 0 320 210" className="mt-3 max-h-[200px] w-full" aria-hidden="true">
                                <circle cx="160" cy="110" r="96" fill="none" stroke="#cc785c" strokeOpacity=".25" strokeWidth="2" />
                                <circle cx="160" cy="110" r="64" fill="none" stroke="#cc785c" strokeOpacity=".45" strokeWidth="2" strokeDasharray="3 7" />
                                <circle cx="160" cy="110" r="32" fill="rgba(26,115,232,.12)" />
                                <circle cx="160" cy="110" r="9" fill="#1a73e8" stroke="#fff" strokeWidth="3" />
                                <g stroke="#fff" strokeWidth="2">
                                    <circle cx="92" cy="70" r="11" fill="#6b4fa3" />
                                    <circle cx="236" cy="78" r="11" fill="#2f7c8a" />
                                    <circle cx="214" cy="170" r="11" fill="#3f7d4e" />
                                    <circle cx="96" cy="166" r="11" fill="#b4532a" />
                                    <circle cx="160" cy="28" r="11" fill="#8a6d1f" />
                                </g>
                            </svg>
                            <DialogPrimitive.Title className="display-md mt-4">See what's around you</DialogPrimitive.Title>
                            <DialogPrimitive.Description className="mt-2 text-body text-muted-text">
                                TripMe uses your location to show sights within walking distance, and refreshes them as you move.
                            </DialogPrimitive.Description>
                            <ul className="mt-5 flex flex-col gap-3.5 text-[15px]">
                                {[
                                    { icon: Smartphone, text: "Only while the app is open" },
                                    { icon: ShieldCheck, text: "Never stored as a location history" },
                                    { icon: Hand, text: "No location? Search or tap the map instead" },
                                ].map(({ icon: Icon, text }) => (
                                    <li key={text} className="flex items-center gap-3">
                                        <Icon className="size-5 flex-none text-primary" />
                                        {text}
                                    </li>
                                ))}
                            </ul>
                            <span className="min-h-6 flex-1" />
                            <Button
                                className="mt-6 w-full"
                                loading={asking}
                                onClick={async () => {
                                    setAsking(true);
                                    await requestLocation({ silent: true });
                                    setAsking(false);
                                    setStep(1);
                                }}
                            >
                                <LocateFixed /> Allow location
                            </Button>
                            <Button
                                variant="ghost"
                                className="mt-2 w-full"
                                onClick={() => {
                                    skipLocation();
                                    setStep(1);
                                }}
                            >
                                Not now
                            </Button>
                        </>
                    )}

                    {step > 0 && (
                        <>
                            <div className="mt-10 grid size-20 place-items-center self-center rounded-full bg-primary-soft text-primary">
                                {step === 1 ? <Heart className="size-9" /> : <Route className="size-9" />}
                            </div>
                            <DialogPrimitive.Title className="display-md mt-6 text-center">{step === 1 ? "Save what you love" : "Plan a route, see what's on the way"}</DialogPrimitive.Title>
                            <DialogPrimitive.Description className="mt-2 text-center text-body text-muted-text">
                                {step === 1
                                    ? "Tap the heart on any place to keep it in Favorites, or sort places into your own lists. Mark them visited to build a travel journal."
                                    : "Set a destination and TripMe lists the sights along the way, checks opening hours, and can plan a whole day for you."}
                            </DialogPrimitive.Description>
                            <span className="min-h-6 flex-1" />
                            <div className="mt-8 flex justify-center gap-1.5" aria-hidden="true">
                                {[0, 1, 2].map((i) => (
                                    <span key={i} className={cn("h-1.5 rounded-full transition-all", i === step ? "w-5 bg-primary" : "w-1.5 bg-hairline")} />
                                ))}
                            </div>
                            <Button className="mt-6 w-full" onClick={() => (step === 1 ? setStep(2) : finish())}>
                                {step === 1 ? "Next" : "Start exploring"}
                            </Button>
                        </>
                    )}
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
};
