import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Bell,
    BellRing,
    ChevronRight,
    CircleDot,
    CloudRain,
    CloudDownload,
    Download,
    Footprints,
    Languages,
    LogOut,
    MapPinCheck,
    MessagesSquare,
    MessageSquareX,
    Ruler,
    Shapes,
    ShieldCheck,
    SunMoon,
    Trash2,
    UserRound,
    Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useMe, useUpdatePreferences } from "@/features/users/hooks/use-users";
import { useSignout } from "@/features/auth/hooks/use-auth";
import { useDeleteAllConversations } from "@/features/conversations/hooks/use-conversations";
import { useOfflinePacks } from "@/features/offline-packs/hooks/use-offline-packs";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { useRainAlerts } from "@/features/notifications/hooks/use-push";
import { RoleTypes } from "@/features/user/interfaces/user.interface";
import { FILTER_CATEGORIES, RADIUS_OPTIONS } from "@/features/places/interfaces/places.interfaces";
import type { Theme, TravelMode, Unit, UpdatePreferencesInput } from "@/features/users/interfaces/users.interfaces";
import { getLanguageLabel } from "@/config/constants/dropdowns/shared/language-form.options";
import { ThemeFormOptions, UnitFormOptions } from "@/config/constants/dropdowns/shared/theme-form.options";
import { TravelModeFormOptions } from "@/config/constants/dropdowns/shared/travel-mode-form.options";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useOnline } from "@/hooks/use-online";
import { formatRadius } from "@/lib/format";
import { Routes } from "@/routes/routes";
import { SettingButton, SettingGroup, SettingRow } from "../components/setting-row";
import { SettingSelect } from "../components/setting-select";
import { CategoriesDialog } from "../components/categories-dialog";
import { DeleteAccountDialog } from "../components/delete-account-dialog";
import { PermissionsSection } from "../components/permissions-section";
import { TravelGroupsSection } from "../components/travel-groups-section";
import { formatBytes } from "../utils/bytes";

/** Profile tab: travel groups, preferences, your data, account and danger zone (mockup `profilePanel`). */
export default function SettingsPage() {
    usePageMetadata({ title: "Profile" });
    useSheetSnap("page");
    const navigate = useNavigate();
    const online = useOnline();
    const me = useMe();
    const update = useUpdatePreferences();
    const signout = useSignout();
    const deleteAll = useDeleteAllConversations();
    const packs = useOfflinePacks();
    const [categoriesOpen, setCategoriesOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteAllOpen, setDeleteAllOpen] = useState(false);
    const [logoutOpen, setLogoutOpen] = useState(false);
    const install = useInstallPrompt();
    const rain = useRainAlerts();

    if (me.isPending) return <SettingsSkeleton />;
    if (!me.data) {
        return (
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-8 text-center md:px-6">
                <p className="text-body text-muted-text">{me.error?.message ?? "Couldn't load your profile."}</p>
                <Button variant="secondary" className="mt-4" onClick={() => void me.refetch()}>
                    Try again
                </Button>
            </div>
        );
    }

    const user = me.data;
    const prefs = user.preferences;
    const set = (data: UpdatePreferencesInput) => update.mutate(data);
    const name = user.display_name || user.email.split("@")[0];
    const localPacks = packs.data?.entries.filter((e) => e.local) ?? [];
    const languageOptions = prefs.supported_languages.map((id) => ({ id, label: getLanguageLabel(id) }));
    const radiusOptions = RADIUS_OPTIONS.map((r) => ({ id: String(r), label: formatRadius(r, prefs.units) }));
    const offlineValue = packs.data ? (localPacks.length ? `${localPacks.length} · ${formatBytes(packs.data.local_bytes)}` : "None") : undefined;

    const logout = () => (localPacks.length ? setLogoutOpen(true) : signout.mutate());

    return (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6 md:pt-5">
            <button
                type="button"
                onClick={() => navigate(Routes.profile.account)}
                className="-mx-2 mt-1 flex w-[calc(100%+1rem)] items-center gap-3.5 rounded-xl p-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${name}, ${user.email}. Edit account details`}
            >
                <div className="grid size-14 flex-none place-items-center rounded-full bg-primary-soft font-serif text-[22px] font-semibold text-primary-pressed" aria-hidden>
                    {name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                    <div className="title-md truncate">{name}</div>
                    <div className="truncate text-sm text-muted-text">{user.email}</div>
                </div>
                <ChevronRight className="size-[18px] flex-none text-muted-text" aria-hidden />
            </button>

            <TravelGroupsSection />

            <SettingGroup title="Preferences">
                <SettingSelect icon={Languages} label="Summary language" value={prefs.language} options={languageOptions} onChange={(language) => set({ language })} disabled={!online} />
                <SettingRow icon={Ruler} label="Units">
                    <Segmented<Unit> label="Units" className="min-w-[116px]" value={prefs.units} options={UnitFormOptions.map((o) => ({ value: o.id, label: o.label }))} onChange={(units) => set({ units })} />
                </SettingRow>
                <SettingSelect<TravelMode>
                    icon={Footprints}
                    label="Default travel mode"
                    value={prefs.default_travel_mode}
                    options={TravelModeFormOptions.map((o) => ({ id: o.id, label: o.label }))}
                    onChange={(default_travel_mode) => set({ default_travel_mode })}
                    disabled={!online}
                />
                <SettingSelect icon={CircleDot} label="Default radius" value={String(prefs.default_radius_m)} options={radiusOptions} onChange={(r) => set({ default_radius_m: Number(r) })} disabled={!online} />
                <SettingButton
                    icon={Shapes}
                    label="Default categories"
                    value={`${prefs.default_categories.filter((c) => FILTER_CATEGORIES.includes(c)).length} of ${FILTER_CATEGORIES.length}`}
                    onClick={() => setCategoriesOpen(true)}
                    disabled={!online}
                />
                <SettingRow icon={SunMoon} label="Theme">
                    <Segmented<Theme> label="Theme" className="min-w-[174px]" value={prefs.theme} options={ThemeFormOptions.map((o) => ({ value: o.id, label: o.label }))} onChange={(theme) => set({ theme })} />
                </SettingRow>
                <SettingRow icon={Bell} label={<label htmlFor="pref-alerts">Proximity alerts</label>}>
                    <Switch id="pref-alerts" checked={prefs.proximity_alerts} onCheckedChange={(proximity_alerts) => set({ proximity_alerts })} />
                </SettingRow>
                <SettingRow
                    icon={MapPinCheck}
                    label={
                        <label htmlFor="pref-visits" className="block">
                            “Are you here?” suggestions
                            <span className="block text-[13px] text-muted-text">Ask to mark saved places as visited</span>
                        </label>
                    }
                >
                    <Switch id="pref-visits" checked={prefs.visit_suggestions} onCheckedChange={(visit_suggestions) => set({ visit_suggestions })} />
                </SettingRow>
            </SettingGroup>

            <PermissionsSection />

            <SettingGroup title="Notifications">
                {rain.support === "supported" ? (
                    <>
                        <SettingRow
                            icon={CloudRain}
                            label={
                                <label htmlFor="pref-rain" className="block">
                                    Rain alerts
                                    <span className="block text-[13px] text-muted-text">
                                        {rain.permission === "denied" ? "Notifications are blocked — tap to see how to allow them" : "A heads-up when rain is about to start near you"}
                                    </span>
                                </label>
                            }
                        >
                            <Switch id="pref-rain" checked={rain.on} onCheckedChange={rain.setOn} disabled={rain.loading || rain.busy || !online} />
                        </SettingRow>
                        {rain.on && <SettingButton icon={BellRing} label="Send a test notification" chevron={false} onClick={rain.sendTest} disabled={rain.testing || !online} />}
                    </>
                ) : rain.support === "needs-install" ? (
                    <SettingButton icon={CloudRain} label="Rain alerts" value="Install TripMe first" onClick={() => navigate(Routes.profile.install)} />
                ) : (
                    <SettingRow icon={CloudRain} label={<span className="block">Rain alerts<span className="block text-[13px] text-muted-text">This browser doesn't support notifications</span></span>} />
                )}
            </SettingGroup>

            <SettingGroup title="App">
                <SettingButton
                    icon={Download}
                    label="Install TripMe"
                    value={install.installed ? "Installed" : undefined}
                    chevron={!install.installed}
                    disabled={install.installed}
                    onClick={() => navigate(Routes.profile.install)}
                />
            </SettingGroup>

            <SettingGroup title="Your data">
                <SettingButton icon={MessagesSquare} label="Conversations" onClick={() => navigate(Routes.profile.conversations)} />
                <SettingButton icon={CloudDownload} label="Offline areas" value={offlineValue} onClick={() => navigate(Routes.profile.offline)} />
                <SettingButton icon={MessageSquareX} label="Delete all conversations" chevron={false} onClick={() => setDeleteAllOpen(true)} disabled={!online} />
            </SettingGroup>

            <SettingGroup title="Account">
                <SettingButton icon={UserRound} label="Account details" hint="Name, email, phone, password" onClick={() => navigate(Routes.profile.account)} />
                <SettingButton icon={ShieldCheck} label="Privacy" onClick={() => navigate(Routes.profile.privacy)} />
                {user.role === RoleTypes.ADMIN && <SettingButton icon={Wrench} label="Admin" onClick={() => navigate(Routes.admin.root)} />}
                <SettingButton icon={LogOut} label="Log out" chevron={false} onClick={logout} disabled={signout.isPending} />
            </SettingGroup>

            <SettingGroup title="Danger zone" className="pb-6">
                <Button variant="destructive-outline" className="mt-3 w-full" onClick={() => setDeleteOpen(true)} disabled={!online}>
                    <Trash2 /> Delete account
                </Button>
                {!online && <p className="mt-2 text-[13px] text-muted-text">You're offline — reconnect to change these settings.</p>}
            </SettingGroup>

            <CategoriesDialog
                open={categoriesOpen}
                value={prefs.default_categories}
                saving={update.isPending}
                onClose={() => setCategoriesOpen(false)}
                onSave={(default_categories) => update.mutate({ default_categories }, { onSuccess: () => setCategoriesOpen(false) })}
            />
            <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
            <ConfirmationDialog
                isOpen={deleteAllOpen}
                onClose={() => setDeleteAllOpen(false)}
                title="Delete all conversations?"
                description="Every question and answer about every place is removed, on all your devices. This can't be undone."
                confirmText="Delete all"
                variant="destructive"
                isLoading={deleteAll.isPending}
                onConfirm={() => deleteAll.mutate(undefined, { onSuccess: () => setDeleteAllOpen(false) })}
            />
            <ConfirmationDialog
                isOpen={logoutOpen}
                onClose={() => setLogoutOpen(false)}
                title="Log out?"
                description={`Offline packs on this device (${localPacks.length}) will be removed. You can download them again after signing in.`}
                confirmText="Log out"
                isLoading={signout.isPending}
                onConfirm={() => signout.mutate()}
            />
        </div>
    );
}

const SettingsSkeleton = () => (
    <div className="min-h-0 flex-1 overflow-hidden px-4 md:px-6 md:pt-5">
        <div className="mt-2 flex items-center gap-3.5">
            <Skeleton className="size-14 rounded-full" />
            <div className="flex-1 space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-4 w-56" />
            </div>
        </div>
        <Skeleton className="mt-8 h-3 w-24" />
        {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="mt-3 h-10 w-full" />
        ))}
    </div>
);
