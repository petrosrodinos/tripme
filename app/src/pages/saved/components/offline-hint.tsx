import type { FC, ReactNode } from "react";
import { WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";

/** Short reason shown next to actions that need a connection (§5.4). */
export const OfflineHint: FC<{ children: ReactNode; className?: string }> = ({ children, className }) => (
    <p role="status" className={cn("caption flex items-center gap-1.5 text-muted-text", className)}>
        <WifiOff className="size-3.5 flex-none" />
        {children}
    </p>
);
