import { forwardRef, type ButtonHTMLAttributes, type FC, type HTMLAttributes, type ReactNode } from "react";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { Overline } from "@/components/ui/overline";
import { cn } from "@/lib/utils";

/** DESIGN.MD `set-row`: 52 px row, muted icon, label, value / control on the right. */
export const settingRowClass = "flex min-h-[52px] w-full items-center gap-3.5 border-b border-hairline-soft text-left text-base text-ink outline-none focus-visible:bg-surface-soft";

interface SettingRowProps extends HTMLAttributes<HTMLDivElement> {
    icon: LucideIcon;
    label: ReactNode;
    children?: ReactNode;
}

/** Static row hosting a control (segmented, switch). */
export const SettingRow: FC<SettingRowProps> = ({ icon: Icon, label, children, className, ...props }) => (
    <div className={cn(settingRowClass, className)} {...props}>
        <Icon className="size-5 flex-none text-muted-text" />
        <span className="min-w-0 flex-1">{label}</span>
        {children}
    </div>
);

interface SettingButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "value"> {
    icon: LucideIcon;
    label: ReactNode;
    value?: ReactNode;
    /** Longer secondary text, shown under the label (use instead of `value` for descriptions). */
    hint?: ReactNode;
    chevron?: boolean;
}

/** Tappable row (navigates or opens a dialog). */
export const SettingButton = forwardRef<HTMLButtonElement, SettingButtonProps>(({ icon: Icon, label, value, hint, chevron = true, className, ...props }, ref) => (
    <button ref={ref} type="button" className={cn(settingRowClass, "cursor-pointer hover:bg-surface-soft/60 disabled:cursor-not-allowed disabled:opacity-50", className)} {...props}>
        <Icon className="size-5 flex-none text-muted-text" />
        <span className="min-w-0 flex-1 py-2">
            <span className="block">{label}</span>
            {hint != null && <span className="block text-[13px] text-muted-text">{hint}</span>}
        </span>
        {value != null && <span className="max-w-[55%] flex-none truncate text-[15px] text-muted-text">{value}</span>}
        {chevron && <ChevronRight className="size-[18px] flex-none text-muted-text" />}
    </button>
));
SettingButton.displayName = "SettingButton";

export const SettingGroup: FC<{ title: string; children: ReactNode; className?: string }> = ({ title, children, className }) => (
    <section className={cn("mt-6", className)} aria-label={title}>
        <Overline>{title}</Overline>
        <div className="mt-1">{children}</div>
    </section>
);
