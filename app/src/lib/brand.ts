/** Black or white text, whichever reads better on the colour (WCAG relative luminance). */
export function readableOn(hex: string): "#000000" | "#ffffff" {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return "#ffffff";
    const [r, g, b] = m.slice(1).map((x) => {
        const c = parseInt(x, 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? "#000000" : "#ffffff";
}

/** The colour mixed with white (amount 0–1). */
export function tint(hex: string, amount: number): string {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return hex;
    return `#${m
        .slice(1)
        .map((x) => Math.round(parseInt(x, 16) + (255 - parseInt(x, 16)) * amount).toString(16).padStart(2, "0"))
        .join("")}`;
}

/** The colour darkened (amount 0–1). */
export function shade(hex: string, amount: number): string {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return hex;
    return `#${m
        .slice(1)
        .map((x) => Math.round(parseInt(x, 16) * (1 - amount)).toString(16).padStart(2, "0"))
        .join("")}`;
}
