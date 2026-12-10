import type { FC } from "react";
import { AlertTriangle, CheckCircle2, CircleDashed, Loader, XCircle, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatusTone = "good" | "warning" | "critical" | "neutral" | "active";

const TONE: Record<StatusTone, { className: string; icon: LucideIcon }> = {
    good: { className: "bg-success/12 text-success", icon: CheckCircle2 },
    warning: { className: "bg-warning/12 text-warning", icon: AlertTriangle },
    critical: { className: "bg-error/12 text-error", icon: XCircle },
    neutral: { className: "bg-surface-card text-muted-text", icon: CircleDashed },
    active: { className: "bg-primary-soft text-primary-pressed", icon: Loader },
};

/** Status chip: icon + label, never colour alone. */
export const StatusPill: FC<{ tone: StatusTone; label: string; title?: string; icon?: LucideIcon }> = ({ tone, label, title, icon }) => {
    const Icon = icon ?? TONE[tone].icon;
    return (
        <span title={title} className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-semibold", TONE[tone].className)}>
            <Icon className="size-3.5" />
            {label}
        </span>
    );
};

