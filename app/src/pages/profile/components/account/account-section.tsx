import type { FC, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AccountSectionProps {
    title: string;
    description?: ReactNode;
    children: ReactNode;
    className?: string;
}

/** One block of the Account page: heading, short explanation, then its form. */
export const AccountSection: FC<AccountSectionProps> = ({ title, description, children, className }) => (
    <section className={cn("border-t border-border py-6 first:border-t-0 first:pt-2", className)} aria-label={title}>
        <h2 className="title-sm">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted-text">{description}</p>}
        <div className="mt-4">{children}</div>
    </section>
);
