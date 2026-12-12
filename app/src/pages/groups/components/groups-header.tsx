import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

interface GroupsHeaderProps {
    title: ReactNode;
    subtitle?: ReactNode;
    back?: { to: string; label: string };
    actions?: ReactNode;
    className?: string;
}

/** Fixed panel header for the Groups screens. */
export const GroupsHeader: FC<GroupsHeaderProps> = ({ title, subtitle, back, actions, className }) => (
    <header className={cn("flex-none px-4 pb-3 pt-1 md:px-6 md:pt-5", className)}>
        <div className="flex min-h-11 items-center gap-2">
            {back && (
                <Link to={back.to} aria-label={back.label} title={back.label} className="-ml-2.5 grid size-11 flex-none place-items-center rounded-full text-ink hover:bg-ink/[.06]">
                    <ArrowLeft className="size-5" />
                </Link>
            )}
            <h1 className="title-md min-w-0 flex-1 truncate md:display-md">{title}</h1>
            {actions}
        </div>
        {subtitle && <div className="mt-1 text-[15px] text-muted-text">{subtitle}</div>}
    </header>
);
