import type { FC, ReactNode } from "react";

/** Headline number with a label and optional context line (text tokens only). */
export const StatTile: FC<{ label: string; value: ReactNode; hint?: ReactNode }> = ({ label, value, hint }) => (
    <div className="rounded-lg border border-hairline bg-canvas px-4 py-3.5">
        <div className="overline">{label}</div>
        <div className="mt-1.5 font-serif text-[26px] font-medium leading-tight text-ink num">{value}</div>
        {hint && <div className="mt-0.5 text-[13px] text-muted-text num">{hint}</div>}
    </div>
);
