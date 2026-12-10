import { Route, Routes as RouterRoutes } from "react-router-dom";
import { Routes } from "@/routes/routes";
import RoutePlannerPage from "./pages/route-planner";
import DayPlannerPage from "./pages/day-planner";
import SavedRoutePage from "./pages/saved-route";

/** Paths relative to `Routes.routes.root` (this section is mounted at `/routes/*`). */
const relative = (path: string) => path.slice(Routes.routes.root.length + 1);
const RELATIVE = { planner: relative(Routes.routes.planner), dayPlan: relative(Routes.routes.day_plan), saved: relative(Routes.routes.saved(":id")) } as const;

/** Routes tab: route planner + saved routes, AI day planner, saved route / plan detail (§3.7–3.9). */
export default function RoutesSection() {
    return (
        <RouterRoutes>
            <Route index element={<RoutePlannerPage />} />
            <Route path={RELATIVE.planner} element={<RoutePlannerPage />} />
            <Route path={RELATIVE.dayPlan} element={<DayPlannerPage />} />
            <Route path={RELATIVE.saved} element={<SavedRoutePage />} />
        </RouterRoutes>
    );
}
