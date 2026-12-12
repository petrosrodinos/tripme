export const UserEvents = {
    /** A user's phone number was set or changed (sign-up or profile edit). */
    PHONE_SET: 'user.phone.set',
    /** Emitted (awaited) right after an account is created, before the session is returned. */
    REGISTERED: 'user.registered',
    /** Emitted (awaited) right before an account is deleted. */
    DELETING: 'user.deleting',
} as const;

export interface UserPhoneSetEvent {
    userId: string;
    phone: string;
}

export interface UserRegisteredEvent {
    userId: string;
    email: string;
    /** Staff invite token the person signed up with (agency console invite). */
    agencyInvite?: string;
}

export interface UserDeletingEvent {
    userId: string;
}
