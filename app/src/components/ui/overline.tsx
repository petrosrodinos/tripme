import type { FC, HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

/** Uppercase section label (DESIGN.MD overline). */
export const Overline: FC<HTMLAttributes<HTMLDivElement>> = ({ className, ...props }) => <div className={cn("overline flex items-center gap-1.5 text-muted-text [&_svg]:size-3.5", className)} {...props} />;
