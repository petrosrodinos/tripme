import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        react(),
        tailwindcss(),
        VitePWA({
            registerType: "autoUpdate",
            // Register the service worker in `vite dev` too, so push / rain alerts can be tested locally.
            devOptions: { enabled: true, type: "classic" },
            includeAssets: ["favicon.svg", "favicon-64.png", "apple-touch-icon.png"],
            manifest: {
                name: "TripMe",
                short_name: "TripMe",
                description: "See what's around you: nearby sights with short, sourced AI summaries, routes, day plans and a travel journal.",
                theme_color: "#faf9f5",
                background_color: "#faf9f5",
                display: "standalone",
                orientation: "portrait",
                start_url: "/explore",
                scope: "/",
                categories: ["travel", "navigation"],
                icons: [
                    { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
                    { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
                    { src: "maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
                ],
            },
            workbox: {
                // App shell, fonts and icons are precached; API data lives in the persisted query cache (IndexedDB).
                globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
                maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
                navigateFallback: "/index.html",
                // Push notification handlers (rain alerts).
                importScripts: ["push-sw.js"],
                runtimeCaching: [
                    {
                        // Wikimedia Commons images (CC-licensed thumbnails).
                        urlPattern: ({ url, request }) => request.destination === "image" && url.hostname === "upload.wikimedia.org",
                        handler: "CacheFirst",
                        options: { cacheName: "tripme-wikimedia", expiration: { maxEntries: 600, maxAgeSeconds: 30 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } },
                    },
                    {
                        // Google photos through the API's signed proxy: kept only until the signature expires (≤ 2 days).
                        urlPattern: ({ url, request }) => request.destination === "image" && /\/places\/[^/]+\/photos\//.test(url.pathname),
                        handler: "CacheFirst",
                        options: { cacheName: "tripme-place-photos", expiration: { maxEntries: 400, maxAgeSeconds: 2 * 24 * 3600 }, cacheableResponse: { statuses: [0, 200] } },
                    },
                ],
            },
        }),
    ],
    build: {
        outDir: "dist",
    },
    server: {
        open: false,
    },
    resolve: {
        alias: {
            "@": path.resolve(__dirname, "./src"),
        },
    },
});
