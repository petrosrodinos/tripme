import { create } from "zustand";
import { devtools, persist } from "zustand/middleware";
import type { AuthSession, SessionUser } from "@/features/user/interfaces/user.interface";

const STORE_KEY = "tripme-auth";

interface AuthState {
    isLoggedIn: boolean;
    user: SessionUser | null;
    access_token: string | null;
    refresh_token: string | null;
    /** Epoch ms when the access token expires. */
    expires_at: number | null;
    setSession: (session: AuthSession) => void;
    updateUser: (user: Partial<SessionUser>) => void;
    clear: () => void;
}

const initialValues = { isLoggedIn: false, user: null, access_token: null, refresh_token: null, expires_at: null };

export const useAuthStore = create<AuthState>()(
    devtools(
        persist(
            (set) => ({
                ...initialValues,
                setSession: (session) =>
                    set({
                        isLoggedIn: true,
                        user: session.user,
                        access_token: session.access_token,
                        refresh_token: session.refresh_token,
                        expires_at: Date.now() + session.expires_in * 1000,
                    }),
                updateUser: (user) => set((state) => ({ user: state.user ? { ...state.user, ...user } : state.user })),
                clear: () => set(initialValues),
            }),
            { name: STORE_KEY },
        ),
        { name: STORE_KEY },
    ),
);

export const getAuthStoreState = () => useAuthStore.getState();
