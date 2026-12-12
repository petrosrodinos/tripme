export const UserEvents = {
    /** A user's phone number was set or changed (sign-up or profile edit). */
    PHONE_SET: 'user.phone.set',
    /** Emitted (awaited) right before an account is deleted. */
    DELETING: 'user.deleting',
} as const;

export interface UserPhoneSetEvent {
    userId: string;
    phone: string;
}

export interface UserDeletingEvent {
    userId: string;
}
