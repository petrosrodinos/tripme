import { lazy, Suspense } from "react";
import { Link, Navigate, NavLink, Route, Routes as RouterRoutes } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";
import { AdminSectionFormOptions } from "@/config/constants/dropdowns/admin/admin-section-form.options";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { Routes } from "@/routes/routes";
import { cn } from "@/lib/utils";
import { TableSkeleton } from "./components/table-skeleton";

const IntegrationsPage = lazy(() => import("./pages/integrations"));
const UsagePage = lazy(() => import("./pages/usage"));
const JobsPage = lazy(() => import("./pages/jobs"));
const SummariesPage = lazy(() => import("./pages/summaries"));

const relative = (path: string) => path.slice(Routes.admin.root.length + 1);

/** Operator dashboard (role ADMIN, outside the app shell). Aggregates only — never user content. */
export default function AdminSection() {
    usePageMetadata({ title: "Admin" });
    return (
        <div className="fixed inset-0 overflow-y-auto bg-canvas text-ink">
            <header className="sticky top-0 z-20 border-b border-hairline bg-canvas/95 pt-safe backdrop-blur">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 md:px-6">
                    <div className="flex items-center gap-2.5">
                        <Logo size={28} withWordmark />
                        <span className="rounded-full bg-surface-card px-2 py-0.5 text-xs font-semibold text-muted-text">Admin</span>
                    </div>
                    <Button variant="ghost" asChild className="-mr-2 gap-1.5 px-3">
                        <Link to={Routes.explore}>
                            <ArrowLeft className="size-[18px]" /> <span className="hidden sm:inline">Back to app</span>
                            <span className="sm:hidden">App</span>
                        </Link>
                    </Button>
                </div>
                <nav aria-label="Admin sections" className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 md:px-4">
                    {AdminSectionFormOptions.map((s) => (
                        <NavLink
                            key={s.id}
                            to={s.id}
                            className={({ isActive }) =>
                                cn(
                                    "flex h-11 flex-none items-center border-b-2 px-3 text-sm font-medium transition-colors",
                                    isActive ? "border-primary text-ink" : "border-transparent text-muted-text hover:text-ink",
                                )
                            }
                        >
                            {s.label}
                        </NavLink>
                    ))}
                </nav>
            </header>
            <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 md:px-6">
                <Suspense fallback={<TableSkeleton />}>
                    <RouterRoutes>
                        <Route index element={<Navigate to={Routes.admin.integrations} replace />} />
                        <Route path={relative(Routes.admin.integrations)} element={<IntegrationsPage />} />
                        <Route path={relative(Routes.admin.usage)} element={<UsagePage />} />
                        <Route path={relative(Routes.admin.jobs)} element={<JobsPage />} />
                        <Route path={relative(Routes.admin.summaries)} element={<SummariesPage />} />
                        <Route path="*" element={<Navigate to={Routes.admin.integrations} replace />} />
                    </RouterRoutes>
                </Suspense>
            </main>
        </div>
    );
}
