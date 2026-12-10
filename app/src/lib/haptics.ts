/** Short haptic tick where supported (save, proximity alert). */
export const vibrate = (pattern: number | number[] = 10) => {
    try {
        if ("vibrate" in navigator) navigator.vibrate(pattern);
    } catch {
        /* unsupported */
    }
};
