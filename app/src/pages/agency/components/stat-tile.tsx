import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

export const StatTile: FC<{ label: string; value: number | string; hint?: ReactNode; to?: string; tone?: "default" | "alert" }> = ({ label, value, hint, to, tone = "default" }) => {
    const body = (
        <>
            <span className="text-[13px] font-medium text-muted-text">{label}</span>
            <span className={cn("text-[28px] font-semibold leading-tight tabular-nums", tone === "alert" && Number(value) > 0 && "text-error")}>{value}</span>
            {hint && <span className="text-[13px] text-muted-text">{hint}</span>}
        </>
    );
    const cls = "flex flex-col gap-0.5 rounded-lg border border-hairline p-4";
    return to ? (
        <Link to={to} className={cn(cls, "outline-none transition-colors hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-primary")}>
            {body}
        </Link>
    ) : (
        <div className={cls}>{body}</div>
    );
};
