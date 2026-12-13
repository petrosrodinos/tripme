import { readFileSync, existsSync } from "node:fs";
import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Native iOS / Android apps (spec §12.3) wrap the same web build (dist/).
 * An agency-branded build (spec §12.9) writes native-brand.json first (scripts/native-brand.mjs):
 * its app id, name and colours replace TripMe's.
 */
interface NativeBrand {
    appId: string;
    appName: string;
    color: string;
    host: string;
}
const brand: NativeBrand | null = existsSync("native-brand.json") ? JSON.parse(readFileSync("native-brand.json", "utf8")) : null;

const config: CapacitorConfig = {
    appId: brand?.appId ?? "app.tripme.mobile",
    appName: brand?.appName ?? "TripMe",
    webDir: "dist",
    android: { backgroundColor: "#faf9f5" },
    ios: { backgroundColor: "#faf9f5", contentInset: "never" },
    plugins: {
        PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
    },
};

export default config;
