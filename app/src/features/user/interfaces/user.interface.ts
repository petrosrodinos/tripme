export const RoleTypes = {
    USER: "USER",
    ADMIN: "ADMIN",
} as const;
export type RoleType = (typeof RoleTypes)[keyof typeof RoleTypes];

export interface SessionUser {
    id: string;
    email: string;
    phone?: string | null;
    display_name: string | null;
    role: RoleType;
    created_at: string;
}

export interface AuthSession {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    user: SessionUser;
}
