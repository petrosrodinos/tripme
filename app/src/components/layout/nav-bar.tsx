import { useState, type FC } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Building2, CloudDownload, Compass, Download, Heart, LogOut, Route, Settings, User } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useSignout } from "@/features/auth/hooks/use-auth";
import { useOfflinePacks } from "@/features/offline-packs/hooks/use-offline-packs";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { useMyInvites } from "@/features/groups/hooks/use-groups";
import { useHasAgency } from "@/features/agencies/hooks/use-agencies";
import { Routes } from "@/routes/routes";
import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { BrandLogo } from "./brand-logo";

const ITEMS = [
    { to: Routes.explore, label: "Explore", icon: Compass },
    { to: Routes.routes.root, label: "Routes", icon: Route },
    { to: Routes.saved.root, label: "Saved", icon: Heart },
    // Travel groups live under Profile (no tab of their own), so Profile stays highlighted there.
    { to: Routes.profile.root, label: "Profile", icon: User, also: [Routes.groups.root, "/trip"] },
];

const within = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/** Bottom tab bar on phones, 72 px rail on tablet / desktop. */
export const NavBar: FC = () => {
    const user = useAuthStore((s) => s.user);
    const initial = (user?.display_name || user?.email || "?").charAt(0).toUpperCase();
    const pendingInvites = useMyInvites().data?.length ?? 0;
    const { pathname } = useLocation();
    return (
        <nav
            aria-label="Main"
            data-nav
            className={cn(
                "z-40 flex bg-canvas",
                "absolute inset-x-0 bottom-0 h-[calc(64px+env(safe-area-inset-bottom))] border-t border-hairline pb-safe",
                "md:static md:h-auto md:w-[72px] md:flex-none md:flex-col md:items-center md:gap-1.5 md:border-r md:border-t-0 md:py-3.5"
            )}
        >
            <div className="mb-3.5 hidden md:block">
                <BrandLogo size={34} />
            </div>
            {ITEMS.map(({ to, label, icon: Icon, also = [] }) => {
                const isActive = [to, ...also].some((base) => within(pathname, base));
                const badge = to === Routes.profile.root && pendingInvites > 0;
                return (
                    <Link
                        key={to}
                        to={to}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                            "group flex flex-1 flex-col items-center justify-center gap-1 tab-label text-muted-text md:h-[60px] md:w-16 md:flex-none md:rounded-xl",
                            isActive && "text-primary"
                        )}
                    >
                        <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors md:h-[30px] md:w-12", isActive ? "bg-primary-soft" : "md:group-hover:bg-ink/[.06]")}>
                            <span className="relative">
                                <Icon className="size-[22px]" strokeWidth={isActive ? 2.4 : 2} />
                                {badge && (
                                    <span
                                        className="absolute -right-1 -top-0.5 size-2.5 rounded-full border-2 border-canvas bg-primary"
                                        aria-label={`${pendingInvites} pending group invite${pendingInvites === 1 ? "" : "s"}`}
                                    />
                                )}
                            </span>
                        </span>
                        {label}
                    </Link>
                );
            })}
            <span className="hidden flex-1 md:block" />
            <AccountMenu initial={initial} name={user?.display_name || null} email={user?.email ?? null} />
        </nav>
    );
};

/** Avatar menu on tablet / desktop: account shortcuts and "Install app". */
const AccountMenu: FC<{ initial: string; name: string | null; email: string | null }> = ({ initial, name, email }) => {
    const navigate = useNavigate();
    const install = useInstallPrompt();
    const signout = useSignout();
    const hasAgency = useHasAgency();
    const packs = useOfflinePacks();
    const [logoutOpen, setLogoutOpen] = useState(false);
    const localPacks = packs.data?.entries.filter((e) => e.local).length ?? 0;
    // Same as Profile: logging out removes offline packs from this device, so ask first when there are any.
    const logout = () => (localPacks ? setLogoutOpen(true) : signout.mutate());
    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger
                    aria-label="Account menu"
                    className="hidden md:grid size-9 place-items-center rounded-full bg-primary-soft font-serif text-[15px] font-semibold text-primary-pressed outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                    {initial}
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="end" sideOffset={10} className="w-56">
                    <DropdownMenuLabel className="font-normal">
                        {name && <div className="truncate font-medium text-ink">{name}</div>}
                        {email && <div className="truncate text-[13px] text-muted-text">{email}</div>}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => navigate(Routes.profile.root)}>
                        <Settings /> Profile & settings
                    </DropdownMenuItem>
                    {hasAgency && (
                        <DropdownMenuItem onSelect={() => navigate(Routes.console.root)}>
                            <Building2 /> Agency console
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onSelect={() => navigate(Routes.profile.offline)}>
                        <CloudDownload /> Offline areas
                    </DropdownMenuItem>
                    {!install.installed && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => navigate(Routes.profile.install)}>
                                <Download /> Install TripMe
                            </DropdownMenuItem>
                        </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={logout} disabled={signout.isPending}>
                        <LogOut /> Log out
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            <ConfirmationDialog
                isOpen={logoutOpen}
                onClose={() => setLogoutOpen(false)}
                title="Log out?"
                description={`Offline packs on this device (${localPacks}) will be removed. You can download them again after signing in.`}
                confirmText="Log out"
                isLoading={signout.isPending}
                onConfirm={() => signout.mutate()}
            />
        </>
    );
};
