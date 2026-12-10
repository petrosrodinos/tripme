import type { FC } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** "Mark as visited" checkbox inside a list row (mockup `.vis-toggle`). Doesn't open the row. */
export const VisitedToggle: FC<{ visited: boolean; name: string; onToggle: () => void }> = ({ visited, name, onToggle }) => (
    <button
        type="button"
        aria-pressed={visited}
        aria-label={visited ? `${name}: visited. Unmark` : `Mark ${name} as visited`}
        onClick={(e) => {
            e.stopPropagation();
            onToggle();
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className={cn("-my-1 mt-1 inline-flex min-h-9 items-center gap-2 rounded-md pr-2 text-[13px] font-medium", visited ? "text-success" : "text-muted-text hover:text-ink")}
    >
        <span className={cn("grid size-[22px] flex-none place-items-center rounded-md border-[1.5px]", visited ? "border-success bg-success text-white" : "border-muted-soft")}>
            {visited && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        {visited ? "Visited" : "Mark as visited"}
    </button>
);
