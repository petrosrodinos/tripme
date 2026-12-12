import type { RoleType } from "@/features/user/interfaces/user.interface";
import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

export const Units = { METRIC: "METRIC", IMPERIAL: "IMPERIAL" } as const;
export type Unit = (typeof Units)[keyof typeof Units];

export const TravelModes = { WALK: "WALK", BICYCLE: "BICYCLE", DRIVE: "DRIVE" } as const;
export type TravelMode = (typeof TravelModes)[keyof typeof TravelModes];

export const Themes = { SYSTEM: "SYSTEM", LIGHT: "LIGHT", DARK: "DARK" } as const;
export type Theme = (typeof Themes)[keyof typeof Themes];

export interface Preferences {
    language: string;
    units: Unit;
    default_travel_mode: TravelMode;
    default_radius_m: number;
    default_categories: PlaceCategory[];
    theme: Theme;
    proximity_alerts: boolean;
    rain_alerts: boolean;
    visit_suggestions: boolean;
    intro_completed: boolean;
    supported_languages: string[];
}

export type UpdatePreferencesInput = Partial<Omit<Preferences, "supported_languages">>;

export interface Me {
    id: string;
    email: string;
    phone: string | null;
    display_name: string | null;
    role: RoleType;
    created_at: string;
    preferences: Preferences;
}

export interface ChangePasswordInput {
    current_password: string;
    new_password: string;
}
