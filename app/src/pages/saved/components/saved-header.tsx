import type { FC, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, List, Map as MapIcon } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { ListMapViewOptions, ListMapViews, type ListMapView } from "@/config/constants/dropdowns/lists/saved-view.options";
import { cn } from "@/lib/utils";

interface SavedHeaderProps {
    title: ReactNode;
    /** Back link (sub-screens). */
    back?: { to: string; label: string };
    view: ListMapView;
    onView: (view: ListMapView) => void;
    /** Buttons right of the title (e.g. overflow menu). */
    actions?: ReactNode;
    children?: ReactNode;
    className?: string;
}

const VIEW_ICONS = { [ListMapViews.LIST]: <List />, [ListMapViews.MAP]: <MapIcon /> };

/** Fixed panel header (mockup `favoritesPanel`): title, phone List / Map toggle, then filters. */
export const SavedHeader: FC<SavedHeaderProps> = ({ title, back, view, onView, actions, children, className }) => (
    <header className={cn("flex-none px-4 pb-3 pt-1 md:px-6 md:pt-5", className)}>
        <div className="flex min-h-11 items-center gap-2">
            {back && (
                <Link
                    to={back.to}
                    aria-label={back.label}
                    title={back.label}
                    className="-ml-2.5 grid size-11 flex-none place-items-center rounded-full text-ink hover:bg-ink/[.06]"
                >
                    <ArrowLeft className="size-5" />
                </Link>
            )}
            <h1 className="title-md min-w-0 flex-1 truncate md:display-md">{title}</h1>
            {actions}
            <Segmented
                className="w-[150px] flex-none md:hidden"
                label="Show as"
                value={view}
                onChange={onView}
                options={ListMapViewOptions.map((o) => ({ value: o.id, label: o.label, icon: VIEW_ICONS[o.id] }))}
            />
        </div>
        {children}
    </header>
);
