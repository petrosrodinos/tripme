import { useState, type FC } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { CloudDownload, Compass, Download, Heart, Route, Settings, User } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InstallAppDialog } from "@/components/pwa/install-app-dialog";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { Routes } from "@/routes/routes";
import { useAuthStore } from "@/stores/auth";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";

const ITEMS = [
    { to: Routes.explore, label: "Explore", icon: Compass },
    { to: Routes.routes.root, label: "Routes", icon: Route },
    { to: Routes.saved.root, label: "Saved", icon: Heart },
    { to: Routes.profile.root, label: "Profile", icon: User },
];

/** Bottom tab bar on phones, 72 px rail on tablet / desktop. */
export const NavBar: FC = () => {
    const user = useAuthStore((s) => s.user);
    const initial = (user?.display_name || user?.email || "?").charAt(0).toUpperCase();
    return (
        <nav
            aria-label="Main"
            data-nav
            className={cn(
                "z-40 flex bg-canvas",
                "absolute inset-x-0 bottom-0 h-[calc(64px+env(safe-area-inset-bottom))] border-t border-hairline pb-safe",
                "md:static md:h-auto md:w-[72px] md:flex-none md:flex-col md:items-center md:gap-1.5 md:border-r md:border-t-0 md:py-3.5",
            )}
        >
            <div className="mb-3.5 hidden md:block">
                <Logo size={34} />
            </div>
            {ITEMS.map(({ to, label, icon: Icon }) => (
                <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) =>
                        cn(
                            "group flex flex-1 flex-col items-center justify-center gap-1 tab-label text-muted-text md:h-[60px] md:w-16 md:flex-none md:rounded-xl",
                            isActive && "text-primary",
                        )
                    }
                >
                    {({ isActive }) => (
                        <>
                            <span
                                className={cn(
                                    "grid h-8 w-14 place-items-center rounded-full transition-colors md:h-[30px] md:w-12",
                                    isActive ? "bg-primary-soft" : "md:group-hover:bg-ink/[.06]",
                                )}
                            >
                                <Icon className="size-[22px]" strokeWidth={isActive ? 2.4 : 2} />
                            </span>
                            {label}
                        </>
                    )}
                </NavLink>
            ))}
            <span className="hidden flex-1 md:block" />
            <AccountMenu initial={initial} name={user?.display_name || null} email={user?.email ?? null} />
        </nav>
    );
};

/** Avatar menu on tablet / desktop: account shortcuts and "Install app". */
const AccountMenu: FC<{ initial: string; name: string | null; email: string | null }> = ({ initial, name, email }) => {
    const navigate = useNavigate();
    const install = useInstallPrompt();
    const [stepsOpen, setStepsOpen] = useState(false);
    const onInstall = async () => {
        if ((await install.install()) === "manual") setStepsOpen(true);
    };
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
                    <DropdownMenuItem onSelect={() => navigate(Routes.profile.offline)}>
                        <CloudDownload /> Offline areas
                    </DropdownMenuItem>
                    {!install.installed && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onSelect={() => void onInstall()}>
                                <Download /> Install TripMe
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>
            <InstallAppDialog open={stepsOpen} ios={install.ios} onClose={() => setStepsOpen(false)} />
        </>
    );
};
