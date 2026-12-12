import type { FC } from "react";
import { Link, useLocation } from "react-router-dom";
import { CheckCircle2, Download, MapPin, Radio, WifiOff, X } from "lucide-react";
import { useIsMutating } from "@tanstack/react-query";
import { useOnline } from "@/hooks/use-online";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { useVisitSuggestion } from "@/hooks/use-visit-suggestions";
import { useUpdateUserPlace } from "@/features/journal/hooks/use-journal";
import { Button } from "@/components/ui/button";
import { usePushAreaSync } from "@/features/notifications/hooks/use-push";
import { useSharingGroups } from "@/features/groups/hooks/use-groups";
import { Routes } from "@/routes/routes";
import { Logo } from "./logo";

/** App-wide notices: offline, pending sync, install prompt, "Are you here?" and location sharing. */
export const AppBanners: FC = () => {
    const online = useOnline();
    const pending = useIsMutating({ predicate: (m) => m.state.isPaused });
    const install = useInstallPrompt();
    const { suggestion, dismiss } = useVisitSuggestion();
    const updatePlace = useUpdateUserPlace();
    usePushAreaSync();
    const sharing = useSharingGroups();
    const { pathname } = useLocation();
    const showSharing = sharing.length > 0 && !install.bannerVisible && !pathname.startsWith(Routes.groups.root);

    return (
        <>
            {!online && (
                <div role="status" className="absolute inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-ink px-4 py-1.5 pt-[calc(env(safe-area-inset-top)+6px)] text-sm text-canvas">
                    <WifiOff className="size-4" /> You're offline — showing saved data{pending ? ` · ${pending} change${pending === 1 ? "" : "s"} will sync` : ""}
                </div>
            )}

            {suggestion && (
                <div
                    role="status"
                    aria-live="polite"
                    className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+72px)] z-[60] flex w-[min(420px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-lg bg-ink py-2.5 pl-3.5 pr-2 text-sm text-canvas shadow-dialog md:left-auto md:right-6 md:top-6 md:translate-x-0"
                >
                    <MapPin className="size-[18px] flex-none" />
                    <span className="flex-1">At {suggestion.name}?</span>
                    <button
                        type="button"
                        className="rounded-md px-2 py-1.5 font-medium text-primary-bright hover:bg-white/10"
                        onClick={() => {
                            updatePlace.mutate({ placeId: suggestion.place_id, data: { visited: true }, message: `Marked ${suggestion.name} as visited` });
                            dismiss(true);
                        }}
                    >
                        <CheckCircle2 className="mr-1 inline size-4 align-[-3px]" />
                        Mark as visited
                    </button>
                    <button type="button" aria-label="Dismiss" className="grid size-8 place-items-center rounded-full hover:bg-white/10" onClick={() => dismiss()}>
                        <X className="size-4" />
                    </button>
                </div>
            )}

            {showSharing && (
                <Link
                    to={sharing.length === 1 ? Routes.groups.detail(sharing[0].id) : Routes.groups.root}
                    className="fixed bottom-[calc(var(--nav-h,0px)+var(--sheet-h,0px)+12px)] left-4 z-[45] flex items-center gap-1.5 rounded-full bg-ink/90 py-1.5 pl-2.5 pr-3 text-[13px] font-medium text-canvas shadow-raised md:bottom-6 md:left-auto md:right-24"
                    title="You're sharing your location — tap to manage"
                >
                    <Radio className="size-4 flex-none text-success" />
                    <span className="max-w-[60vw] truncate md:max-w-[240px]">{sharing.length === 1 ? `Sharing with ${sharing[0].name}` : `Sharing with ${sharing.length} groups`}</span>
                </Link>
            )}

            {install.bannerVisible && (
                <div className="fixed inset-x-4 bottom-[calc(var(--nav-h,0px)+var(--sheet-h,0px)+12px)] z-[55] flex items-center gap-3 rounded-lg bg-surface-card p-3 shadow-raised md:inset-x-auto md:bottom-6 md:right-6 md:w-[380px]">
                    <Logo size={36} />
                    <div className="flex-1">
                        <div className="title-sm">Install TripMe</div>
                        <div className="text-sm text-muted-text">Open it from your home screen, even offline.</div>
                    </div>
                    <Button size="sm" onClick={() => void install.install()}>
                        <Download /> Install
                    </Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Dismiss" onClick={install.dismissBanner}>
                        <X />
                    </Button>
                </div>
            )}
        </>
    );
};
