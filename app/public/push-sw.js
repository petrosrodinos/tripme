/* Web Push handlers, imported into the generated Workbox service worker (vite.config.ts → workbox.importScripts). */
self.addEventListener("push", (event) => {
    let data = {};
    try {
        data = event.data ? event.data.json() : {};
    } catch {
        data = { body: event.data ? event.data.text() : "" };
    }
    const title = data.title || "TripMe";
    event.waitUntil(
        self.registration.showNotification(title, {
            body: data.body || "",
            icon: "/pwa-192x192.png",
            badge: "/favicon-64.png",
            tag: data.tag,
            renotify: !!data.tag,
            data: { url: data.url || "/explore" },
        }),
    );
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const url = new URL(event.notification.data?.url || "/explore", self.location.origin).href;
    event.waitUntil(
        self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
            const open = wins.find((w) => w.url.startsWith(self.location.origin));
            if (open) {
                open.focus();
                return open.navigate ? open.navigate(url) : undefined;
            }
            return self.clients.openWindow(url);
        }),
    );
});
