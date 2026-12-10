import { useState, type FC } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import UnsavedChangesDialog from "@/components/ui/unsaved-changes-dialog";
import { CategoryFilterChip } from "@/components/places/category-chip";
import { useUnsavedChangesGuard } from "@/hooks/use-unsaved-changes-guard";
import { FILTER_CATEGORIES, type PlaceCategory } from "@/features/places/interfaces/places.interfaces";

interface CategoriesDialogProps {
    open: boolean;
    value: PlaceCategory[];
    saving: boolean;
    onSave: (categories: PlaceCategory[]) => void;
    onClose: () => void;
}

const sameSet = (a: PlaceCategory[], b: PlaceCategory[]) => a.length === b.length && a.every((c) => b.includes(c));

/** Default category filters for Nearby (§3.15). */
export const CategoriesDialog: FC<CategoriesDialogProps> = ({ open, value, saving, onSave, onClose }) => {
    const [selected, setSelected] = useState<PlaceCategory[]>(value);
    const [lastValue, setLastValue] = useState(value);
    // Re-sync with the saved value whenever it changes or the dialog reopens.
    if (lastValue !== value) {
        setLastValue(value);
        setSelected(value);
    }

    const dirty = !sameSet(selected, value);
    const { requestClose, dialogProps } = useUnsavedChangesGuard({
        isDirty: dirty,
        disabled: saving,
        onClose: () => {
            setSelected(value);
            onClose();
        },
    });

    const toggle = (c: PlaceCategory) => setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]));

    return (
        <>
            <Dialog open={open} onOpenChange={(o) => !o && requestClose()}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>Default categories</DialogTitle>
                        <DialogDescription>Nearby starts with these categories selected. You can still change filters on the map.</DialogDescription>
                    </DialogHeader>
                    <div className="flex flex-wrap gap-2 py-1">
                        {FILTER_CATEGORIES.map((c) => (
                            <CategoryFilterChip key={c} category={c} selected={selected.includes(c)} onToggle={() => toggle(c)} />
                        ))}
                    </div>
                    {selected.length === 0 && <p className="text-sm text-error">Pick at least one category.</p>}
                    <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <Button variant="ghost" onClick={requestClose} disabled={saving}>
                            Cancel
                        </Button>
                        <Button onClick={() => onSave(selected)} disabled={!dirty || selected.length === 0} loading={saving}>
                            Save
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            <UnsavedChangesDialog {...dialogProps} />
        </>
    );
};
