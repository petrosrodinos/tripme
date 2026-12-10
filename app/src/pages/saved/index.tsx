import { Navigate, Route, Routes as RouterRoutes } from "react-router-dom";
import { Routes } from "@/routes/routes";
import ListsOverviewPage from "@/pages/saved/pages/lists-overview";
import ListDetailPage from "@/pages/saved/pages/list-detail";
import JournalPage from "@/pages/saved/pages/journal";
import RecapPage from "@/pages/saved/pages/recap";

/** Path of a Saved sub-screen relative to the section root (this component is mounted at `/saved/*`). */
const relative = (path: string) => path.slice(Routes.saved.root.length + 1);

/** Saved tab (§3.6, §3.12): lists overview, list detail, journal and the printable trip recap. */
export default function SavedSection() {
    return (
        <RouterRoutes>
            <Route index element={<ListsOverviewPage />} />
            <Route path={relative(Routes.saved.list(":id"))} element={<ListDetailPage />} />
            <Route path={relative(Routes.saved.journal)} element={<JournalPage />} />
            <Route path={relative(Routes.saved.recap)} element={<RecapPage />} />
            <Route path="*" element={<Navigate to={Routes.saved.root} replace />} />
        </RouterRoutes>
    );
}
