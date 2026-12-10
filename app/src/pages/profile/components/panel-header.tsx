import type { FC, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Routes } from "@/routes/routes";

interface PanelHeaderProps {
    title: string;
    subtitle?: ReactNode;
    /** Where the back button goes (defaults to Profile). */
    backTo?: string;
    backLabel?: string;
    actions?: ReactNode;
}

/** Fixed header for Profile sub-screens: back to Profile, serif title, optional actions. */
export const PanelHeader: FC<PanelHeaderProps> = ({ title, subtitle, backTo = Routes.profile.root, backLabel = "Profile", actions }) => {
    const navigate = useNavigate();
    return (
        <div className="flex-none px-4 pb-3 pt-1 md:px-6 md:pt-5">
            <div className="flex items-center justify-between gap-2">
                <Button variant="ghost" onClick={() => navigate(backTo)} className="-ml-2 gap-1.5 px-2">
                    <ArrowLeft className="size-[18px]" /> {backLabel}
                </Button>
                {actions}
            </div>
            <h1 className="display-md mt-2">{title}</h1>
            {subtitle && <div className="mt-1 text-[15px] text-muted-text">{subtitle}</div>}
        </div>
    );
};
