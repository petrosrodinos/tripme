import type { FC, ReactNode } from "react";

export const AuthCard: FC<{ title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }> = ({ title, subtitle, children, footer }) => (
    <div className="flex flex-col gap-6">
        <div className="text-center">
            <h1 className="display-md">{title}</h1>
            {subtitle && <p className="mt-2 text-body">{subtitle}</p>}
        </div>
        <div className="rounded-xl border border-hairline bg-surface-card p-5 sm:p-6">{children}</div>
        {footer && <div className="text-center text-sm text-body">{footer}</div>}
    </div>
);
