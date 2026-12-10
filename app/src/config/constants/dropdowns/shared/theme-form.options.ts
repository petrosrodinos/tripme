import type { Theme, Unit } from "@/features/users/interfaces/users.interfaces";

export const ThemeFormOptions: { id: Theme; label: string }[] = [
    { id: "SYSTEM", label: "Auto" },
    { id: "LIGHT", label: "Light" },
    { id: "DARK", label: "Dark" },
];

export const UnitFormOptions: { id: Unit; label: string }[] = [
    { id: "METRIC", label: "km" },
    { id: "IMPERIAL", label: "mi" },
];
