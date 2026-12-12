import { create } from "zustand";

export type PermissionKind = "location" | "notifications";

interface PermissionHelpState {
    /** Which blocked permission the help dialog explains; null = closed. */
    kind: PermissionKind | null;
    open: (kind: PermissionKind) => void;
    close: () => void;
}

export const usePermissionHelpStore = create<PermissionHelpState>()((set) => ({
    kind: null,
    open: (kind) => set({ kind }),
    close: () => set({ kind: null }),
}));

/** Tells the user a permission is blocked and how to allow it again (a dialog in place, no navigation). */
export const showPermissionHelp = (kind: PermissionKind) => usePermissionHelpStore.getState().open(kind);
