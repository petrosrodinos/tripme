import { create } from "zustand";
import { createJSONStorage, devtools, persist, type StateStorage } from "zustand/middleware";

const COOKIE = "tripme-agency";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** The active agency lives in a first-party cookie (no personal data: only the agency id), like the session. */
const cookieStorage: StateStorage = {
    getItem: (name) => {
        const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
        return hit ? decodeURIComponent(hit.slice(name.length + 1)) : null;
    },
    setItem: (name, value) => {
        const secure = location.protocol === "https:" ? "; Secure" : "";
        document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax${secure}`;
    },
    removeItem: (name) => {
        document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
    },
};

interface AgencyState {
    /** The agency the console works in (spec §12.7); null = the first one I belong to. */
    activeAgencyId: string | null;
    setActiveAgencyId: (id: string | null) => void;
}

export const useAgencyStore = create<AgencyState>()(
    devtools(
        persist(
            (set) => ({
                activeAgencyId: null,
                setActiveAgencyId: (activeAgencyId) => set({ activeAgencyId }),
            }),
            { name: COOKIE, storage: createJSONStorage(() => cookieStorage) },
        ),
        { name: "agency" },
    ),
);

/** For non-React code (sign-out, mutation callbacks). */
export const getAgencyStoreState = () => useAgencyStore.getState();
