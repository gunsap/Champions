"use client";
import { useEffect } from "react";

/** How long the app can sit in the background before it reloads on return. */
const STALE_MS = 10 * 60 * 1000;

/**
 * Keeps the installed (home-screen) app fresh.
 * - Removes any service worker left from older versions, and its caches. The app no
 *   longer uses one: on iPhone it made the home-screen app hang.
 * - After a long break in the background, reloads so the app never runs stale code.
 */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.update().catch(() => {}).then(() => r.unregister()))))
        .catch(() => {});
    }
    if ("caches" in window) {
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))).catch(() => {});
    }

    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > STALE_MS) window.location.reload();
    };
    // Safari can also restore a page from its back/forward cache.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && hiddenAt && Date.now() - hiddenAt > STALE_MS) window.location.reload();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);
  return null;
}
