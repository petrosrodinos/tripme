import type { FC } from "react";
import { cn } from "@/lib/utils";

interface LogoProps {
    size?: number;
    withWordmark?: boolean;
    className?: string;
}

/** Map-pin mark with a cream compass star, plus the serif wordmark (DESIGN.MD brand). */
export const Logo: FC<LogoProps> = ({ size = 32, withWordmark = false, className }) => (
    <span className={cn("inline-flex items-center gap-2", className)}>
        <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 2C9.9 2 5 6.8 5 12.8 5 21 16 30 16 30s11-9 11-17.2C27 6.8 22.1 2 16 2z" fill="#cc785c" />
            <path d="M16 6.8l1.7 4.3 4.3 1.7-4.3 1.7L16 18.8l-1.7-4.3-4.3-1.7 4.3-1.7z" fill="#faf9f5" />
        </svg>
        {withWordmark && <span className="font-serif text-xl font-semibold text-ink">TripMe</span>}
    </span>
);
