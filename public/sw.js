// Retired service worker.
// The installed iPhone app kept running an old service worker, which made it hang
// while the same site worked in Safari. The app no longer uses a service worker:
// any phone that still has one picks up this file, which clears its caches and
// removes itself. iPhone and Android can still add the app to the home screen.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
