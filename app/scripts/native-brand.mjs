#!/usr/bin/env node
/**
 * Prepares the native iOS / Android projects for one agency's own store app (spec §12.9), or back to TripMe.
 *
 *   node scripts/native-brand.mjs --host trips.acme.com --app-id com.acme.trips [--api https://api.example.com]
 *   node scripts/native-brand.mjs --clear
 *
 * Reads the agency's public branding for its custom domain from the API (name, colour, logo), then:
 *  - writes native-brand.json (read by capacitor.config.ts and android/app/build.gradle),
 *  - sets the iOS bundle id and display name,
 *  - builds the web app with VITE_BRAND_HOST (the app shows the agency's brand everywhere), runs `cap sync`,
 *  - generates the app icons and splash screens from the agency's icon and colour (@capacitor/assets).
 * Signing, store listings and the Firebase / APNs setup stay per agency (see docs/Native_Apps.md).
 */
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(
    process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1] && !all[i + 1].startsWith("--") ? all[i + 1] : true]] : acc), []),
);
const DEFAULT = { appId: "app.tripme.mobile", appName: "TripMe", color: "#a9583e", host: "tripme.logiqdev.com" };
const run = (cmd, env = {}) => execSync(cmd, { cwd: root, stdio: "inherit", env: { ...process.env, ...env } });

const envFile = (name) => {
    const p = join(root, ".env");
    if (!existsSync(p)) return undefined;
    const line = readFileSync(p, "utf8").split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim() || undefined;
};

const setIos = ({ appId, appName }) => {
    const pbx = join(root, "ios/App/App.xcodeproj/project.pbxproj");
    writeFileSync(pbx, readFileSync(pbx, "utf8").replace(/PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g, `PRODUCT_BUNDLE_IDENTIFIER = ${appId};`));
    const plist = join(root, "ios/App/App/Info.plist");
    writeFileSync(plist, readFileSync(plist, "utf8").replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${appName.replace(/[<&]/g, "")}$2`));
};

const assets = (iconPath, color) => {
    mkdirSync(join(root, "assets"), { recursive: true });
    copyFileSync(iconPath, join(root, "assets/logo.png"));
    run(`npx capacitor-assets generate --android --ios --iconBackgroundColor "#ffffff" --iconBackgroundColorDark "#ffffff" --splashBackgroundColor "${color}" --splashBackgroundColorDark "${color}"`);
};

const validId = (id) => /^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(id);

if (args.clear) {
    rmSync(join(root, "native-brand.json"), { force: true });
    setIos(DEFAULT);
    run("npx vite build", { VITE_BRAND_HOST: "" });
    run("npx cap sync");
    assets(join(root, "public/pwa-512x512.png"), "#faf9f5");
    console.log("Native projects are TripMe again.");
    process.exit(0);
}

const host = String(args.host ?? "").trim().toLowerCase();
const appId = String(args["app-id"] ?? "");
const api = String(args.api ?? envFile("VITE_API_URL") ?? "").replace(/\/$/, "");
if (!host || !validId(appId) || !api) {
    console.error("Usage: node scripts/native-brand.mjs --host <agency custom domain> --app-id <reverse-DNS id, e.g. com.acme.trips> [--api <API URL>]\n       node scripts/native-brand.mjs --clear");
    process.exit(1);
}

const res = await fetch(`${api}/branding?host=${encodeURIComponent(host)}`);
const { branding } = res.ok ? await res.json() : { branding: null };
if (!branding) {
    console.error(`No agency uses ${host} as its custom domain (set it in the agency's Settings first).`);
    process.exit(1);
}
const brand = { appId, appName: branding.app_name ?? branding.name, color: branding.brand_color ?? DEFAULT.color, host };
writeFileSync(join(root, "native-brand.json"), JSON.stringify(brand, null, 2) + "\n");
setIos(brand);

const icon = await fetch(`${api}/branding/icon?host=${encodeURIComponent(host)}&size=1024`);
if (!icon.ok) {
    console.error(`Couldn't download the agency's icon (${icon.status}).`);
    process.exit(1);
}
const iconPath = join(root, "assets/.agency-icon.png");
mkdirSync(join(root, "assets"), { recursive: true });
writeFileSync(iconPath, Buffer.from(await icon.arrayBuffer()));

run("npx vite build", { VITE_BRAND_HOST: host });
run("npx cap sync");
assets(iconPath, brand.color);
console.log(`\nNative projects are now "${brand.appName}" (${appId}). Next: add its google-services.json / GoogleService-Info.plist, sign and build (docs/Native_Apps.md).`);
