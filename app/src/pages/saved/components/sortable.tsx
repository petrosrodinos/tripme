import type { FC, HTMLAttributes, ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

interface SortableListProps {
    ids: string[];
    onReorder: (ids: string[]) => void;
    children: ReactNode;
}

/** Vertical drag-to-reorder (pointer, touch and keyboard: focus the handle, Space, arrows, Space). */
export const SortableList: FC<SortableListProps> = ({ ids, onReorder, children }) => {
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!over || active.id === over.id) return;
        const from = ids.indexOf(String(active.id));
        const to = ids.indexOf(String(over.id));
        if (from < 0 || to < 0) return;
        onReorder(arrayMove(ids, from, to));
    };
    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                {children}
            </SortableContext>
        </DndContext>
    );
};

export type HandleProps = HTMLAttributes<HTMLElement>;

interface SortableItemProps {
    id: string;
    disabled?: boolean;
    children: (handle: HandleProps | null) => ReactNode;
}

/** A row that can be dragged by its handle; `children` receives the handle props (null when disabled). */
export const SortableItem: FC<SortableItemProps> = ({ id, disabled, children }) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Translate.toString(transform), transition }}
            className={cn("relative bg-canvas", isDragging && "z-10 shadow-raised")}
        >
            {children(disabled ? null : ({ ...attributes, ...listeners } as HandleProps))}
        </div>
    );
};

/** 44 px grip button for a sortable row. */
export const DragHandle: FC<{ handle: HandleProps; label: string; className?: string }> = ({ handle, label, className }) => (
    <button
        type="button"
        {...handle}
        aria-label={label}
        onClick={(e) => e.stopPropagation()}
        className={cn("grid h-11 w-8 flex-none cursor-grab touch-none place-items-center rounded-md text-muted-text hover:text-ink active:cursor-grabbing", className)}
    >
        <GripVertical className="size-4" />
    </button>
);
