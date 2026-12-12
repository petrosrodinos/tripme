export interface SignInUser {
    email: string;
    password: string;
}

export interface SignUpUser {
    email: string;
    password: string;
    display_name?: string;
    phone?: string;
    /** Staff invite token from an agency's invite link: the new account joins that agency. */
    agency_invite?: string;
}

export interface ResetPasswordInput {
    token: string;
    password: string;
}
