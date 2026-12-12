import type { Country } from "react-phone-number-input";

/** Country preselected in every phone input (sign-up, profile, group invites). */
export const DEFAULT_PHONE_COUNTRY: Country = "GR";

/** Dialog `onOpenAutoFocus`: start in the number field rather than on the country picker. */
export const focusPhoneField = (e: Event) => {
    const input = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLInputElement>('input[type="tel"]');
    if (!input) return;
    e.preventDefault();
    input.focus();
};
