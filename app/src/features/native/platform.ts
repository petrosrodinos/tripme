import { Capacitor } from "@capacitor/core";

/**
 * The one place that knows whether the app runs inside the native iOS / Android shell (spec §12.3).
 * Features ask these helpers instead of checking the platform themselves.
 */
export const isNative = (): boolean => Capacitor.isNativePlatform();

export type NativePlatform = "android" | "ios";

/** "android" | "ios" in the native apps, null on the web. */
export const nativePlatform = (): NativePlatform | null => {
    const p = Capacitor.getPlatform();
    return p === "android" || p === "ios" ? p : null;
};

/**
 * In a branded build (scripts/native-brand.mjs) the app is the agency's: its custom domain, baked in at
 * build time, stands in for the browser's host (the WebView's host is always "localhost").
 */
export const BRAND_HOST: string | null = import.meta.env.VITE_BRAND_HOST || null;
