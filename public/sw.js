// Service worker: only makes the app installable.
// It deliberately has NO fetch handler. Intercepting page loads in a service worker
// made the installed app on iPhone freeze when iOS woke it from the background,
// so every request now goes straight to the network, as in a normal browser tab.
// Installing this version also removes the old version's cache.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
