export interface SignInUser {
    email: string;
    password: string;
}

export interface SignUpUser {
    email: string;
    password: string;
    display_name?: string;
    phone?: string;
}

export interface ResetPasswordInput {
    token: string;
    password: string;
}
