// Retired service worker. The app no longer uses one (it made the home-screen app
// hang on iPhone); the page itself unregisters any old worker, the standard way.
// If a phone still fetches this file, it does nothing: no fetch handler, and it
// does not unregister itself, which some iOS versions handle badly.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
