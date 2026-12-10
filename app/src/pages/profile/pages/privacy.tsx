import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { PrivacyContent } from "@/pages/privacy/components/privacy-content";
import { Routes } from "@/routes/routes";
import { PanelHeader } from "../components/panel-header";

/** The public privacy page, inside the Profile panel. */
export default function ProfilePrivacyPage() {
    usePageMetadata({ title: "Privacy" });
    useSheetSnap("page");
    return (
        <>
            <PanelHeader
                title="Privacy"
                actions={
                    <Link to={Routes.privacy} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                        Full page <ExternalLink className="size-3.5" />
                    </Link>
                }
            />
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 md:px-6">
                <PrivacyContent />
            </div>
        </>
    );
}
