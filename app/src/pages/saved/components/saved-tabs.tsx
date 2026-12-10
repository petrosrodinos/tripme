import type { FC } from "react";
import { useNavigate } from "react-router-dom";
import { BookOpen, Bookmark } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { SavedSectionOptions, SavedSections, type SavedSection } from "@/config/constants/dropdowns/lists/saved-view.options";
import { Routes } from "@/routes/routes";

const ICONS = { [SavedSections.LISTS]: <Bookmark />, [SavedSections.JOURNAL]: <BookOpen /> };
const PATHS = { [SavedSections.LISTS]: Routes.saved.root, [SavedSections.JOURNAL]: Routes.saved.journal };

/** Saved tab: Lists · Journal (§3.6). */
export const SavedTabs: FC<{ value: SavedSection }> = ({ value }) => {
    const navigate = useNavigate();
    return (
        <Segmented
            className="mt-3"
            label="Saved section"
            value={value}
            onChange={(v) => navigate(PATHS[v])}
            options={SavedSectionOptions.map((o) => ({ value: o.id, label: o.label, icon: ICONS[o.id] }))}
        />
    );
};
