import type { ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent, type DraggableAttributes, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { cn } from "@/lib/utils";

export interface DragHandleProps {
    attributes: DraggableAttributes;
    listeners: DraggableSyntheticListeners;
    setActivatorNodeRef: (el: HTMLElement | null) => void;
}

interface SortableListProps<T> {
    items: T[];
    getId: (item: T) => string;
    onReorder: (items: T[]) => void;
    renderItem: (item: T, index: number, handle: DragHandleProps, dragging: boolean) => ReactNode;
    disabled?: boolean;
}

/** Vertical drag-to-reorder list (pointer + keyboard); drag starts from the item's handle. */
export function SortableList<T>({ items, getId, onReorder, renderItem, disabled }: SortableListProps<T>) {
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
    const ids = items.map(getId);
    const onDragEnd = (e: DragEndEvent) => {
        if (!e.over || e.active.id === e.over.id) return;
        const from = ids.indexOf(String(e.active.id));
        const to = ids.indexOf(String(e.over.id));
        if (from < 0 || to < 0) return;
        onReorder(arrayMove(items, from, to));
    };
    return (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
                {items.map((item, i) => (
                    <SortableItem key={ids[i]} id={ids[i]}>
                        {(handle, dragging) => renderItem(item, i, handle, dragging)}
                    </SortableItem>
                ))}
            </SortableContext>
        </DndContext>
    );
}

function SortableItem({ id, children }: { id: string; children: (handle: DragHandleProps, dragging: boolean) => ReactNode }) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
    return (
        <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn("relative", isDragging && "z-10 opacity-90")}>
            {children({ attributes, listeners, setActivatorNodeRef }, isDragging)}
        </div>
    );
}

/** Grip button that starts a drag (also focusable for keyboard reordering). */
export const DragHandle = ({ handle, label, className }: { handle: DragHandleProps; label: string; className?: string }) => (
    <button
        type="button"
        ref={handle.setActivatorNodeRef}
        {...handle.attributes}
        {...handle.listeners}
        aria-label={label}
        className={cn("grid size-9 flex-none cursor-grab touch-none place-items-center rounded-full text-muted-text hover:bg-surface-card active:cursor-grabbing", className)}
    >
        <GripVertical className="size-4" />
    </button>
);
