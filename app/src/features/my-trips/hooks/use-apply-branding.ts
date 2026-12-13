import { useEffect } from "react";
import { useAuthStore } from "@/stores/auth";
import { environments } from "@/config/environments";
import type { AgencyBranding } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { readableOn, shade, tint } from "@/lib/brand";
import { useHostBranding, useMyTrips } from "./use-my-trips";
import { BRAND_HOST } from "@/features/native/platform";

const VARS = ["--primary", "--primary-foreground", "--primary-pressed", "--primary-soft", "--ring"] as const;

/** The app's own host(s): no branding lookup there. */
const ownHost = (host: string) => {
    try {
        return host === new URL(environments.APP_URL).hostname || host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
    } catch {
        return host === "localhost";
    }
};

/** The custom domain this app is served on, or null on TripMe's own hosts. */
export const customHost = (): string | null => {
    // An agency-branded native build carries its agency's domain (the WebView's own host is "localhost").
    if (BRAND_HOST) return BRAND_HOST;
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    return host && !ownHost(host) ? host : null;
};

/** Points <head> at a new href for the duration, restoring the old one after. */
const swapLink = (selector: string, attr: "href" | "content" | "type", value: string) => {
    const els = [...document.head.querySelectorAll<HTMLElement>(selector)];
    const old = els.map((el) => el.getAttribute(attr));
    els.forEach((el) => el.setAttribute(attr, value));
    return () => els.forEach((el, i) => (old[i] == null ? el.removeAttribute(attr) : el.setAttribute(attr, old[i]!)));
};

/**
 * On an agency's custom domain the installed app is the agency's: the manifest (name, colour, icons)
 * and the tab / home-screen icons come from the API, built from its branding.
 */
export const useCustomDomainApp = () => {
    const host = customHost();
    const branding = useHostBranding(host);
    const id = branding.data?.branding?.organization_id;
    const version = `${branding.data?.branding?.logo_url ? "logo" : "none"}-${branding.data?.branding?.brand_color ?? ""}`;
    useEffect(() => {
        if (!host || !id) return;
        const api = environments.API_URL.replace(/\/$/, "");
        const q = `host=${encodeURIComponent(host)}&v=${encodeURIComponent(version)}`;
        const undo = [
            swapLink('link[rel="manifest"]', "href", `${api}/branding/manifest.webmanifest?${q}`),
            swapLink('link[rel="apple-touch-icon"]', "href", `${api}/branding/icon?${q}&size=512`),
            swapLink('link[rel="icon"]', "href", `${api}/branding/icon?${q}&size=192`),
        ];
        // Every favicon (the SVG one included) now points at the brand's PNG.
        undo.push(swapLink('link[rel="icon"]', "type", "image/png"));
        if (!document.head.querySelector('link[rel="manifest"]')) {
            const link = document.createElement("link");
            link.rel = "manifest";
            link.href = `${api}/branding/manifest.webmanifest?${q}`;
            document.head.appendChild(link);
            undo.push(() => link.remove());
        }
        return () => undo.forEach((f) => f());
    }, [host, id, version]);
};

/** The app's name for copy ("New to Acme Tours?"): the custom domain's agency, else TripMe. */
export const useAppName = (): string => {
    const b = useHostBranding(customHost()).data?.branding;
    return b ? (b.app_name ?? b.name) : "TripMe";
};

/** The agency brand on this device right now: a custom domain's, else the trip the traveller is on. */
export const useActiveBranding = (): AgencyBranding | null => {
    const byHost = useHostBranding(customHost());
    const loggedIn = useAuthStore((s) => s.isLoggedIn);
    const trips = useMyTrips(loggedIn);
    if (byHost.data?.branding) return byHost.data.branding;
    // Travellers (not the agency's own staff) on a trip running now.
    return trips.data?.find((t) => t.status === "ongoing" && !t.staff_role)?.branding ?? null;
};

/** Applies a brand colour to the app's theme (and the app name to the tab title) while mounted. */
export const useApplyBranding = (b: AgencyBranding | null | undefined) => {
    const color = b?.brand_color ?? null;
    const name = b ? (b.app_name ?? b.name) : null;
    useEffect(() => {
        const root = document.documentElement;
        if (!color) return;
        const dark = root.classList.contains("dark");
        root.style.setProperty("--primary", color);
        root.style.setProperty("--ring", color);
        root.style.setProperty("--primary-foreground", readableOn(color));
        root.style.setProperty("--primary-pressed", shade(color, 0.2));
        root.style.setProperty("--primary-soft", dark ? shade(color, 0.7) : tint(color, 0.85));
        const undoTheme = swapLink('meta[name="theme-color"]', "content", color);
        return () => {
            VARS.forEach((v) => root.style.removeProperty(v));
            undoTheme();
        };
    }, [color]);
    useEffect(() => {
        if (!name) return;
        document.documentElement.dataset.brand = name;
        // The title already set by the page ("Explore · TripMe") switches now; later pages read dataset.brand.
        document.title = document.title.replace(/TripMe$/, name);
        return () => {
            delete document.documentElement.dataset.brand;
            if (document.title.endsWith(name)) document.title = `${document.title.slice(0, -name.length)}TripMe`;
        };
    }, [name]);
};
