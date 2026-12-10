import { useState, type FC, type ReactNode } from "react";
import { CheckCircle2, CloudDownload, Download, EllipsisVertical, Map, Share, SquarePlus, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Overline } from "@/components/ui/overline";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { isAndroid } from "@/stores/install";
import { PanelHeader } from "../components/panel-header";

type Platform = "android" | "ios";

const Step: FC<{ n: number; children: ReactNode }> = ({ n, children }) => (
    <li className="flex items-start gap-3">
        <span className="grid size-6 flex-none place-items-center rounded-full bg-primary-soft text-[13px] font-semibold text-primary-pressed">{n}</span>
        <span className="pt-0.5 text-[15px] text-ink">{children}</span>
    </li>
);

const Icon: FC<{ children: ReactNode }> = ({ children }) => <span className="mx-0.5 inline-flex translate-y-[3px] text-primary [&_svg]:size-[18px]">{children}</span>;

const Note: FC<{ children: ReactNode }> = ({ children }) => <p className="mt-4 rounded-md bg-surface-card px-3 py-2.5 text-[13px] text-body">{children}</p>;

/** Android (and desktop Chrome / Edge): one-tap install where the browser offers it, menu steps otherwise. */
const AndroidSteps: FC = () => {
    const install = useInstallPrompt();
    return (
        <>
            {install.canPrompt ? (
                <>
                    <p className="text-[15px] text-body">Your browser can install TripMe directly. Tap the button and confirm.</p>
                    <Button className="mt-4 w-full sm:w-auto" size="lg" onClick={() => void install.install()}>
                        <Download /> Install TripMe
                    </Button>
                    <Overline className="mt-6">Or from the browser menu</Overline>
                </>
            ) : (
                <p className="text-[15px] text-body">Open TripMe in Chrome, then:</p>
            )}
            <ol className="mt-3 flex flex-col gap-3">
                <Step n={1}>
                    Tap the menu
                    <Icon>
                        <EllipsisVertical />
                    </Icon>
                    in the top-right corner of Chrome.
                </Step>
                <Step n={2}>
                    Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </Step>
                <Step n={3}>
                    Tap <strong>Install</strong>. TripMe appears on your home screen and in your app list.
                </Step>
            </ol>
            <Note>Don't see the option? Open this page in Chrome (or Edge / Samsung Internet) rather than inside another app's browser.</Note>
        </>
    );
};

/** iPhone / iPad: there is no install prompt, only Share → Add to Home Screen. */
const IosSteps: FC = () => (
    <>
        <p className="text-[15px] text-body">Open TripMe in Safari, then:</p>
        <ol className="mt-3 flex flex-col gap-3">
            <Step n={1}>
                Tap
                <Icon>
                    <Share />
                </Icon>
                <strong>Share</strong> at the bottom of the screen (top-right on iPad).
            </Step>
            <Step n={2}>
                Scroll down and choose
                <Icon>
                    <SquarePlus />
                </Icon>
                <strong>Add to Home Screen</strong>.
            </Step>
            <Step n={3}>
                Make sure <strong>Open as Web App</strong> is on, then tap <strong>Add</strong>.
            </Step>
            <Step n={4}>Open TripMe from its new icon on your home screen.</Step>
        </ol>
        <Note>If you opened the link inside Instagram, Gmail or another app, first open it in Safari: tap the menu and choose “Open in Safari”.</Note>
    </>
);

const BENEFITS = [
    { icon: Map, text: "Opens full-screen like a normal app, straight from your home screen" },
    { icon: CloudDownload, text: "Saved places and offline areas work without a connection" },
    { icon: Zap, text: "Starts faster and keeps you signed in" },
];

/** How to install TripMe as an app on Android and iPhone (Profile → Install TripMe). */
export default function InstallPage() {
    usePageMetadata({ title: "Install TripMe" });
    useSheetSnap("page");
    const install = useInstallPrompt();
    const [platform, setPlatform] = useState<Platform>(() => (install.ios ? "ios" : isAndroid() ? "android" : install.canPrompt ? "android" : "ios"));

    return (
        <>
            <PanelHeader title="Install TripMe" subtitle="Add TripMe to your home screen — no app store needed." />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                {install.installed ? (
                    <div className="mt-2 flex items-center gap-3 rounded-lg bg-surface-card p-4">
                        <CheckCircle2 className="size-6 flex-none text-primary" />
                        <p className="text-[15px] text-ink">TripMe is installed on this device. Open it from your home screen.</p>
                    </div>
                ) : (
                    <>
                        <ul className="mt-2 flex flex-col gap-2.5">
                            {BENEFITS.map(({ icon: BIcon, text }) => (
                                <li key={text} className="flex items-start gap-3 text-[15px] text-body">
                                    <BIcon className="mt-0.5 size-[18px] flex-none text-primary" />
                                    {text}
                                </li>
                            ))}
                        </ul>
                        <Segmented
                            className="mt-6 max-w-md"
                            label="Your phone"
                            value={platform}
                            onChange={setPlatform}
                            options={[
                                { value: "android", label: "Android" },
                                { value: "ios", label: "iPhone / iPad" },
                            ]}
                        />
                        <div className="mt-5 max-w-md">{platform === "android" ? <AndroidSteps /> : <IosSteps />}</div>
                    </>
                )}
            </div>
        </>
    );
}
