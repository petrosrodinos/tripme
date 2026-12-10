import { ListItemSorts, type ListItemSort } from "@/features/lists/interfaces/lists.interfaces";

export const ListItemSortFormOptions: { id: ListItemSort; label: string }[] = [
    { id: ListItemSorts.ADDED, label: "Date added" },
    { id: ListItemSorts.NAME, label: "Name" },
    { id: ListItemSorts.DISTANCE, label: "Distance" },
    { id: ListItemSorts.CUSTOM, label: "Custom order" },
];

export const getListItemSortLabel = (id: ListItemSort) => ListItemSortFormOptions.find((o) => o.id === id)?.label ?? "Date added";
