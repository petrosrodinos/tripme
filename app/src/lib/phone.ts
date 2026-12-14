import { parsePhoneNumber, type Country } from "react-phone-number-input";

/** Country preselected in every phone input (sign-up, profile, group invites). */
export const DEFAULT_PHONE_COUNTRY: Country = "GR";

/** Dialog `onOpenAutoFocus`: start in the number field rather than on the country picker. */
export const focusPhoneField = (e: Event) => {
    const input = (e.currentTarget as HTMLElement | null)?.querySelector<HTMLInputElement>('input[type="tel"]');
    if (!input) return;
    e.preventDefault();
    input.focus();
};

/**
 * A stored phone as the shared phone input's value (E.164). Older entries were typed by hand
 * ("+30 210 123 4567", "6912345678"): read them with the default country; unreadable ones are kept as typed.
 */
export const toE164 = (v: string | null | undefined): string => {
    if (!v) return "";
    try {
        return parsePhoneNumber(v, DEFAULT_PHONE_COUNTRY)?.number ?? v;
    } catch {
        return v;
    }
};
