import { useEffect, useState, type FC, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bell, Building2, Check, ChevronsUpDown, Contact, LayoutDashboard, Map as MapIcon, Menu, Plus, RotateCw, Settings, Sparkles, Store, Users } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Logo } from "@/components/layout/logo";
import { ApiError } from "@/config/api/axios";
import { AGENCIES_KEY, useActiveAgency, useAgency, useSwitchAgency } from "@/features/agencies/hooks/use-agencies";
import { useBranding, useOverview } from "@/features/agency-workspace/hooks/use-workspace";
import { getOrgRoleLabel } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/routes";
import { getAgencyStoreState } from "@/stores/agency";
import { AgencyFormDialog } from "../components/agency-form-dialog";
import { PageSkeleton } from "../components/page-skeleton";
import type { ConsoleContext } from "./console-context";

interface NavItem {
    to: string;
    label: string;
    icon: typeof LayoutDashboard;
    end?: boolean;
    badge?: "alerts" | "requests";
}

const NAV: NavItem[] = [
    { to: Routes.console.root, label: "Overview", icon: LayoutDashboard, end: true },
    { to: Routes.console.trips, label: "Trips", icon: MapIcon },
    { to: Routes.console.customers, label: "Customers", icon: Contact },
    { to: Routes.console.alerts, label: "Alerts", icon: Bell, badge: "alerts" },
    { to: Routes.console.partners, label: "Partners & extras", icon: Store, badge: "requests" },
    { to: Routes.console.knowledge, label: "AI guide", icon: Sparkles },
    { to: Routes.console.team, label: "Team", icon: Users },
    { to: Routes.console.settings, label: "Settings", icon: Settings },
];

/**
 * The agency console (spec §12.7) at /console: a sidebar of sections on desktop, a top bar with a drawer
 * on phones. It works in the active agency (switcher at the top of the sidebar; saved in a cookie). Links
 * that must open a given agency (notifications, emails) add ?agency=<id>. With no agency yet it offers to
 * create one.
 */
const AgencyLayout: FC = () => {
    const qc = useQueryClient();
    const { agency: active, agencies, query } = useActiveAgency();
    const switchAgency = useSwitchAgency();
    const [params, setParams] = useSearchParams();
    const wanted = params.get("agency");
    const agency = useAgency(active?.id ?? "");
    const [menuOpen, setMenuOpen] = useState(false);
    const { pathname } = useLocation();

    // ?agency=<id> (a notification about another agency): switch to it if I belong to it, then tidy the address.
    useEffect(() => {
        if (!wanted || !query.data) return;
        if (query.data.some((a) => a.id === wanted)) switchAgency(wanted);
        const next = new URLSearchParams(params);
        next.delete("agency");
        setParams(next, { replace: true });
    }, [wanted, query.data, params, setParams, switchAgency]);

    // Removed from the agency, or it was deleted meanwhile: fall back to another one.
    const gone = agency.error instanceof ApiError && (agency.error.status === 404 || agency.error.status === 403);
    useEffect(() => {
        if (!gone || !active) return;
        qc.removeQueries({ queryKey: ["agencies", active.id] });
        qc.setQueryData<{ id: string }[]>(AGENCIES_KEY, (list) => list?.filter((a) => a.id !== active.id));
        if (getAgencyStoreState().activeAgencyId === active.id) getAgencyStoreState().setActiveAgencyId(null);
        void qc.invalidateQueries({ queryKey: AGENCIES_KEY });
    }, [gone, active, qc]);

    if (query.isPending || wanted) return <Frame><PageSkeleton /></Frame>;
    if (query.isError)
        return (
            <Frame>
                <EmptyState
                    icon={Building2}
                    title="Couldn't load your agencies"
                    description={query.error.message}
                    action={
                        <Button variant="secondary" onClick={() => void query.refetch()}>
                            <RotateCw /> Retry
                        </Button>
                    }
                />
            </Frame>
        );
    if (!active) return <NoAgency />;
    if (!agency.data) {
        if (agency.isPending || gone) return <Frame><PageSkeleton /></Frame>;
        return (
            <Frame>
                <EmptyState icon={Building2} title="Couldn't open this agency" description={agency.error?.message} action={<Button onClick={() => void agency.refetch()}>Retry</Button>} />
            </Frame>
        );
    }

    const agencyId = agency.data.id;
    const current = NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)))?.label ?? agency.data.name;
    const context: ConsoleContext = { agencyId };

    return (
        <div className="flex min-h-dvh">
            {/* Desktop sidebar */}
            <aside className="sticky top-0 hidden h-dvh w-64 flex-none flex-col border-r border-hairline bg-surface-soft lg:flex">
                <SidebarContent agencyId={agencyId} agencies={agencies} />
            </aside>

            <div className="flex min-w-0 flex-1 flex-col">
                {/* Phone / tablet top bar */}
                <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-hairline bg-canvas/95 px-2 pt-safe backdrop-blur lg:hidden">
                    <Button variant="ghost" size="icon" aria-label="Open the menu" onClick={() => setMenuOpen(true)}>
                        <Menu />
                    </Button>
                    <AgencyMark agencyId={agencyId} name={agency.data.name} className="size-8" />
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-muted-text">{agency.data.name}</div>
                        <div className="truncate font-semibold leading-tight">{current}</div>
                    </div>
                    <AlertsBell agencyId={agencyId} />
                </header>
                <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                    <SheetContent side="left" className="flex w-[280px] flex-col bg-surface-soft p-0">
                        <SheetTitle className="sr-only">Agency menu</SheetTitle>
                        <SheetDescription className="sr-only">Sections of the agency console</SheetDescription>
                        <SidebarContent agencyId={agencyId} agencies={agencies} onNavigate={() => setMenuOpen(false)} />
                    </SheetContent>
                </Sheet>

                <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-16 pt-5 md:px-8 md:pt-8">
                    {/* Keyed by agency: switching never shows the previous agency's page state. */}
                    <Outlet key={agencyId} context={context} />
                </main>
            </div>
        </div>
    );
};

/** A plain page with the app's header: loading, errors and "create your agency". */
const Frame: FC<{ children: ReactNode }> = ({ children }) => (
    <>
        <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95 pt-safe backdrop-blur">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 md:px-6">
                <Link to={Routes.explore} className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary">
                    <Logo size={28} withWordmark />
                    <span className="rounded-full bg-surface-card px-2 py-0.5 text-xs font-semibold text-muted-text">Console</span>
                </Link>
                <Button variant="ghost" asChild className="-mr-2 gap-1.5 px-3">
                    <Link to={Routes.explore}>
                        <ArrowLeft className="size-[18px]" /> <span className="hidden sm:inline">Back to app</span>
                        <span className="sm:hidden">App</span>
                    </Link>
                </Button>
            </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 md:px-6">{children}</main>
    </>
);

/** Not in any agency yet: create one (staff join from their invite link instead). */
const NoAgency: FC = () => {
    const navigate = useNavigate();
    const [createOpen, setCreateOpen] = useState(false);
    return (
        <Frame>
            <EmptyState
                icon={Building2}
                title="Run your group trips on TripMe"
                description="Create your agency, add your guides, and give every traveller the meeting point, their guide and a live headcount on their phone. Working for an agency? Open the invite link they sent you."
                action={
                    <Button onClick={() => setCreateOpen(true)}>
                        <Plus /> Create your agency
                    </Button>
                }
            />
            <AgencyFormDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={() => navigate(Routes.console.root, { replace: true })} />
        </Frame>
    );
};

/** The agency's logo when it has one (Settings → Branding), else a building. */
const AgencyMark: FC<{ agencyId: string; name: string; className?: string }> = ({ agencyId, name, className }) => {
    const branding = useBranding(agencyId);
    const [broken, setBroken] = useState<string | null>(null);
    const logo = branding.data?.logo_url;
    if (logo && broken !== logo)
        return (
            <span className={cn("grid flex-none place-items-center overflow-hidden rounded-md border border-hairline bg-white", className)}>
                <img src={logo} alt={`${name} logo`} className="size-full object-contain p-0.5" onError={() => setBroken(logo)} />
            </span>
        );
    return (
        <span className={cn("grid flex-none place-items-center rounded-md bg-primary-soft text-primary", className)}>
            <Building2 className="size-1/2" />
        </span>
    );
};

const AlertsBell: FC<{ agencyId: string }> = ({ agencyId }) => {
    const overview = useOverview(agencyId);
    const open = overview.data?.counts.open_alerts ?? 0;
    return (
        <Button variant="ghost" size="icon" asChild aria-label={open ? `${open} open alerts` : "Alerts"}>
            <Link to={Routes.console.alerts} className="relative">
                <Bell />
                {open > 0 && <span className="absolute right-1.5 top-1.5 grid min-w-[18px] place-items-center rounded-full bg-error px-1 text-[11px] font-bold leading-[18px] text-white">{open}</span>}
            </Link>
        </Button>
    );
};

const SidebarContent: FC<{ agencyId: string; agencies: { id: string; name: string; role: Parameters<typeof getOrgRoleLabel>[0] }[]; onNavigate?: () => void }> = ({ agencyId, agencies, onNavigate }) => {
    const navigate = useNavigate();
    const switchAgency = useSwitchAgency();
    const agency = useAgency(agencyId);
    const overview = useOverview(agencyId);
    const [createOpen, setCreateOpen] = useState(false);
    const counts = overview.data?.counts;
    const badge = (b?: NavItem["badge"]) => (b === "alerts" ? counts?.open_alerts : b === "requests" ? counts?.open_requests : 0) ?? 0;
    const a = agency.data!;

    const select = (id: string) => {
        onNavigate?.();
        if (id === agencyId) return;
        switchAgency(id);
        // The page I was on belongs to the previous agency (a trip, a customer): start at the overview.
        navigate(Routes.console.root);
    };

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
                        <button
                            type="button"
                            aria-label="Switch agency"
                            className="flex w-full items-center gap-2.5 rounded-lg border border-hairline bg-canvas p-2.5 text-left outline-none hover:bg-surface-card focus-visible:ring-2 focus-visible:ring-primary"
                        >
                            <AgencyMark agencyId={agencyId} name={a.name} className="size-9" />
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-[15px] font-semibold">{a.name}</span>
                                <span className="block truncate text-[13px] text-muted-text">{getOrgRoleLabel(a.role)}</span>
                            </span>
                            <ChevronsUpDown className="size-4 flex-none text-muted-text" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" className="w-60">
                        <DropdownMenuLabel>Your agencies</DropdownMenuLabel>
                        {agencies.map((x) => (
                            <DropdownMenuItem key={x.id} onSelect={() => select(x.id)}>
                                <Building2 />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate">{x.name}</span>
                                    <span className="block truncate text-[12px] text-muted-text">{getOrgRoleLabel(x.role)}</span>
                                </span>
                                {x.id === agencyId && <Check className="text-primary" />}
                            </DropdownMenuItem>
                        ))}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={() => setCreateOpen(true)}>
                            <Plus /> New agency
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
                                    to={n.to}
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
            <AgencyFormDialog
                open={createOpen}
                onOpenChange={setCreateOpen}
                onCreated={() => {
                    onNavigate?.();
                    navigate(Routes.console.root);
                }}
            />
        </>
    );
};

export default AgencyLayout;
