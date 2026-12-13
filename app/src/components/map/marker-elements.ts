import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Check, Crosshair, Flag, Heart, Bookmark, Star, type LucideIcon } from "lucide-react";
import { categoryStyle } from "@/config/categories";
import type { MapMarker } from "@/stores/map";

const iconCache = new Map<string, string>();

/** Lucide icon as an SVG string (cached), for plain-DOM Google Advanced Markers. */
const iconSvg = (key: string, Icon: LucideIcon, size: number, extra: Record<string, unknown> = {}) => {
    const k = `${key}:${size}:${JSON.stringify(extra)}`;
    let svg = iconCache.get(k);
    if (!svg) {
        svg = renderToStaticMarkup(createElement(Icon, { size, strokeWidth: 2.2, "aria-hidden": true, ...extra }));
        iconCache.set(k, svg);
    }
    return svg;
};

export interface MarkerVisualState {
    hovered: boolean;
    selected: boolean;
}

/** Builds the DOM for one TripMe marker (DESIGN.MD map markers). */
export const buildMarkerElement = (marker: MapMarker, state: MarkerVisualState): HTMLElement => {
    if (marker.variant === "member") return buildMemberElement(marker);
    if (marker.variant === "meeting") return buildMeetingElement(marker);
    const style = categoryStyle(marker.category);
    const el = document.createElement("div");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", marker.label);
    el.tabIndex = 0;

    if (marker.variant === "origin" || marker.variant === "destination") {
        el.className = "tm-od";
        el.textContent = marker.text ?? (marker.variant === "origin" ? "A" : "B");
        return el;
    }

    if (marker.variant === "numbered") {
        el.className = `tm-num${state.selected ? " is-selected" : ""}${state.hovered ? " is-hover" : ""}`;
        el.style.background = style.color;
        el.innerHTML = `${marker.number ?? ""}<span class="tm-nb" style="color:${style.color}">${iconSvg(marker.category, style.icon, 11)}</span>`;
        return el;
    }

    el.className = `tm-marker${state.selected ? " is-selected" : ""}${state.hovered ? " is-hover" : ""}${marker.visited ? " is-visited" : ""}`;
    const size = state.selected ? 22 : 18;
    let badge = "";
    if (marker.favorite) badge = `<span class="tm-badge" style="background:#d64561">${iconSvg("fav", Heart, 9, { fill: "currentColor" })}</span>`;
    else if (marker.saved) badge = `<span class="tm-badge" style="background:#a9583e">${iconSvg("saved", Bookmark, 9, { fill: "currentColor" })}</span>`;
    else if (marker.visited) badge = `<span class="tm-badge" style="background:#2f7d4a">${iconSvg("vis", Check, 10)}</span>`;
    if (marker.variant === "partner") badge = `<span class="tm-badge" style="background:#c28a00">${iconSvg("partner", Star, 9, { fill: "currentColor" })}</span>`;
    el.innerHTML = `<div class="tm-pin" style="background:${marker.color ?? style.color}"><span>${iconSvg(marker.category, style.icon, size)}</span></div>${badge}`;
    return el;
};

/** A travel group's meeting point: its name above a flag pin whose tip marks the spot. */
const buildMeetingElement = (marker: MapMarker): HTMLElement => {
    const el = document.createElement("div");
    el.className = "tm-meeting";
    el.setAttribute("role", marker.placeId ? "button" : "img");
    el.setAttribute("aria-label", marker.label);
    if (marker.placeId) el.tabIndex = 0;
    const pin = document.createElement("div");
    pin.className = "tm-meeting-pin";
    pin.innerHTML = iconSvg("meeting", Flag, 18, { fill: "currentColor" });
    const name = document.createElement("div");
    name.className = "tm-meeting-name";
    name.textContent = marker.text ?? "";
    el.append(name, pin);
    return el;
};

/** A travel-group member: round avatar with initials, a small pointer, faded when the position is old. */
const buildMemberElement = (marker: MapMarker): HTMLElement => {
    const el = document.createElement("div");
    el.className = `tm-member${marker.stale ? " is-stale" : ""}`;
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", marker.label);
    const avatar = document.createElement("div");
    avatar.className = "tm-member-avatar";
    avatar.style.background = marker.color ?? "#5e5d59";
    avatar.textContent = marker.text ?? "?";
    el.appendChild(avatar);
    return el;
};

export const buildUserElement = (heading: number | null): HTMLElement => {
    const el = document.createElement("div");
    el.className = "tm-me";
    el.setAttribute("aria-label", "Your location");
    el.innerHTML = `${heading != null ? `<div class="tm-me-cone" style="transform:translate(-50%,-50%) rotate(${heading - 30}deg)"></div>` : ""}<div class="tm-me-dot"></div>`;
    return el;
};

export const buildVirtualElement = (): HTMLElement => {
    const el = document.createElement("div");
    el.className = "tm-vpin";
    el.setAttribute("aria-label", "Exploring point");
    el.innerHTML = iconSvg("crosshair", Crosshair, 22);
    return el;
};

export const buildClusterElement = (count: number, color: string): HTMLElement => {
    const el = document.createElement("div");
    const size = Math.min(52, 36 + Math.log2(count) * 3);
    el.className = "tm-cluster";
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.background = color;
    el.style.boxShadow = `0 0 0 7px ${color}40, 0 2px 4px rgba(20,20,19,.3)`;
    el.textContent = String(count);
    el.setAttribute("aria-label", `${count} places, zoom in`);
    return el;
};
