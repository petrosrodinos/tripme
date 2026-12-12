import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft } from "lucide-react";

interface PageTitleProps {
    title: string;
    subtitle?: ReactNode;
    back?: { to: string; label: string };
    actions?: ReactNode;
}

/** Console page heading: optional back link, title, subtitle and actions on the right. */
export const PageTitle: FC<PageTitleProps> = ({ title, subtitle, back, actions }) => (
    <div className="mb-6">
        {back && (
            <Link to={back.to} className="mb-2 inline-flex items-center gap-1 text-sm font-medium text-muted-text hover:text-ink">
                <ChevronLeft className="size-4" /> {back.label}
            </Link>
        )}
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
                <h1 className="display-md truncate">{title}</h1>
                {subtitle && <div className="mt-1 text-[15px] text-muted-text">{subtitle}</div>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
    </div>
);
