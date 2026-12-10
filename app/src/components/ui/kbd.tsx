import type { FC, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const Kbd: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <kbd className={cn("hidden h-[22px] min-w-[22px] items-center justify-center rounded-[5px] border border-hairline bg-surface-soft px-1.5 font-mono text-xs text-muted-text md:inline-flex", className)}>{children}</kbd>
);
