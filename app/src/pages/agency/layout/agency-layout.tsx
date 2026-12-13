import { useState, type FC } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Bell, Building2, Check, ChevronsUpDown, Contact, LayoutDashboard, Map as MapIcon, Menu, Plus, Settings, Sparkles, Store, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Logo } from "@/components/layout/logo";
import { ApiError } from "@/config/api/axios";
import { useAgencies, useAgency } from "@/features/agencies/hooks/use-agencies";
import { useOverview } from "@/features/agency-workspace/hooks/use-workspace";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { PageSkeleton } from "../components/page-skeleton";

interface NavItem {
    to: (id: string) => string;
    label: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
    badge?: "alerts" | "requests";
}

const NAV: NavItem[] = [
    { to: Routes.agency.detail, label: "Overview", icon: LayoutDashboard, end: true },
    { to: Routes.agency.trips, label: "Trips", icon: MapIcon },
    { to: Routes.agency.customers, label: "Customers", icon: Contact },
    { to: Routes.agency.alerts, label: "Alerts", icon: Bell, badge: "alerts" },
    { to: Routes.agency.partners, label: "Partners & extras", icon: Store, badge: "requests" },
    { to: Routes.agency.knowledge, label: "AI guide", icon: Sparkles },
    { to: Routes.agency.team, label: "Team", icon: Users },
    { to: Routes.agency.settings, label: "Settings", icon: Settings },
];

/**
 * The agency's business dashboard (spec §12.7): a sidebar of sections on desktop, a top bar with a
 * drawer on phones. Every section lives under /agency/:agencyId.
 */
const AgencyLayout: FC = () => {
    const { agencyId = "" } = useParams();
    const agency = useAgency(agencyId);
    const [menuOpen, setMenuOpen] = useState(false);
    const { pathname } = useLocation();

    if (agency.isPending) return <PageSkeleton />;
    if (!agency.data) {
        if (agency.error instanceof ApiError && (agency.error.status === 404 || agency.error.status === 403)) return <Navigate to={Routes.agency.root} replace />;
        return (
            <div className="p-6">
                <EmptyState icon={Building2} title="Couldn't open this agency" description={agency.error?.message} action={<Button onClick={() => void agency.refetch()}>Retry</Button>} />
            </div>
        );
    }

    const current = NAV.find((n) => (n.end ? pathname === n.to(agencyId) : pathname.startsWith(n.to(agencyId))))?.label ?? agency.data.name;

    return (
        <div className="flex min-h-dvh">
            {/* Desktop sidebar */}
            <aside className="sticky top-0 hidden h-dvh w-64 flex-none flex-col border-r border-hairline bg-surface-soft lg:flex">
                <SidebarContent agencyId={agencyId} />
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                {/* Phone / tablet top bar */}
                <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-hairline bg-canvas/95 px-2 pt-safe backdrop-blur lg:hidden">
                    <Button variant="ghost" size="icon" aria-label="Open the menu" onClick={() => setMenuOpen(true)}>
                        <Menu />
                    </Button>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-muted-text">{agency.data.name}</div>
                        <div className="truncate font-semibold leading-tight">{current}</div>
                    </div>
                    <AlertsBell agencyId={agencyId} />
                </header>
                <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                    <SheetContent side="left" className="flex w-[280px] flex-col bg-surface-soft p-0">
                        <SheetTitle className="sr-only">Agency menu</SheetTitle>
                        <SheetDescription className="sr-only">Sections of the agency dashboard</SheetDescription>
                        <SidebarContent agencyId={agencyId} onNavigate={() => setMenuOpen(false)} />
                    </SheetContent>
                </Sheet>

                <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 md:px-8 md:pt-8">
                    <Outlet />
                </main>
            </div>
        </div>
    );
};

const AlertsBell: FC<{ agencyId: string }> = ({ agencyId }) => {
    const overview = useOverview(agencyId);
    const open = overview.data?.counts.open_alerts ?? 0;
    return (
        <Button variant="ghost" size="icon" asChild aria-label={open ? `${open} open alerts` : "Alerts"}>
            <Link to={Routes.agency.alerts(agencyId)} className="relative">
                <Bell />
                {open > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-[18px] place-items-center rounded-full bg-error px-1 text-[11px] font-bold leading-[18px] text-white">{open}</span>}
            </Link>
        </Button>
    );
};

const SidebarContent: FC<{ agencyId: string; onNavigate?: () => void }> = ({ agencyId, onNavigate }) => {
    const navigate = useNavigate();
    const agencies = useAgencies();
    const agency = useAgency(agencyId);
    const overview = useOverview(agencyId);
    const counts = overview.data?.counts;
    const badge = (b?: NavItem["badge"]) => (b === "alerts" ? counts?.open_alerts : b === "requests" ? counts?.open_requests : 0) ?? 0;
    const a = agency.data!;

    return (
        <>
            <div className="flex items-center gap-2 px-4 pb-2 pt-4 pt-safe">
                <Link to={Routes.explore} className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary" onClick={onNavigate}>
                    <Logo size={26} withWordmark />
                </Link>
            </div>
            <div className="px-3 pb-2">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button type="button" className="flex w-full items-center gap-2.5 rounded-lg border border-hairline bg-canvas p-2.5 text-left outline-none hover:bg-surface-card focus-visible:ring-2 focus-visible:ring-primary">
                            <span className="grid size-9 flex-none place-items-center rounded-md bg-primary-soft text-primary">
                                <Building2 className="size-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                                <span className="block truncate text-[13px] text-muted-text">{getOrgRoleLabel(a.role)}</span>
                            </span>
                            <ChevronsUpDown className="size-4 flex-none text-muted-text" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-60">
                        <DropdownMenuLabel>Your agencies</DropdownMenuLabel>
                        {(agencies.data ?? []).map((x) => (
                            <DropdownMenuItem
                                key={x.id}
                                onSelect={() => {
                                    navigate(Routes.agency.detail(x.id));
                                    onNavigate?.();
                                }}
                            >
                                <Building2 /> <span className="flex-1 truncate">{x.name}</span> {x.id === agencyId && <Check className="text-primary" />}
                            </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            onSelect={() => {
                                navigate(Routes.agency.root);
                                onNavigate?.();
                            }}
                        >
                            <Plus /> All agencies / new agency
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
            <nav aria-label="Agency sections" className="flex-1 overflow-y-auto px-3 py-2">
                <ul className="flex flex-col gap-0.5">
                    {NAV.map((n) => {
                        const count = badge(n.badge);
                        return (
                            <li key={n.label}>
                                <NavLink
                                    to={n.to(agencyId)}
                                    end={n.end}
                                    onClick={onNavigate}
                                    className={({ isActive }) =>
                                        cn(
                                            "flex h-10 items-center gap-3 rounded-lg px-3 text-[15px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary",
                                            isActive ? "bg-primary-soft text-primary" : "text-ink hover:bg-surface-card",
                                        )
                                    }
                                >
                                    <n.icon className="size-[18px] flex-none" />
                                    <span className="flex-1 truncate">{n.label}</span>
                                    {count > 0 && <span className={cn("grid min-w-[22px] place-items-center rounded-full px-1.5 text-[12px] font-bold leading-[22px]", n.badge === "alerts" ? "bg-error text-white" : "bg-surface-strong text-ink")}>{count}</span>}
                                </NavLink>
                            </li>
                        );
                    })}
                </ul>
            </nav>
            <div className="border-t border-hairline p-3 pb-safe">
                <Button variant="ghost" asChild className="w-full justify-start gap-3 px-3">
                    <Link to={Routes.explore} onClick={onNavigate}>
                        <ArrowLeft className="size-[18px]" /> Back to the app
                    </Link>
                </Button>
            </div>
        </>
    );
};

export default AgencyLayout;
