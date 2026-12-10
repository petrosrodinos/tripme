export const AuthRoles = {
    ADMIN: 'ADMIN',
    USER: 'USER',
} as const;

export type AuthRole = (typeof AuthRoles)[keyof typeof AuthRoles];

export interface RequestMeta {
    ip?: string;
    userAgent?: string;
}
