import type { FC, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
    icon: LucideIcon;
    title: string;
    description?: ReactNode;
    action?: ReactNode;
    className?: string;
}

/** Round icon, title, one line of help and an optional action (DESIGN.MD empty states). */
export const EmptyState: FC<EmptyStateProps> = ({ icon: Icon, title, description, action, className }) => (
    <div className={cn("flex flex-col items-center px-6 pb-4 pt-7 text-center", className)}>
        <div className="mb-3.5 grid size-16 place-items-center rounded-full bg-surface-card text-muted-text">
            <Icon className="size-7" />
        </div>
        <div className="title-md">{title}</div>
        {description && <p className="mt-2 max-w-[320px] text-body text-muted-text">{description}</p>}
        {action && <div className="mt-4">{action}</div>}
    </div>
);
