"use client";
import { useEffect } from "react";

/** How long the app can sit in the background before it reloads on return. */
const STALE_MS = 10 * 60 * 1000;

export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
        .then((r) => r.update())
        .catch(() => {});
    }

    // iPhone keeps an installed web app frozen in memory for hours. When it comes back,
    // its page can point at code from an older release or hold dead network requests,
    // and taps then do nothing. After a long break, start fresh with a full reload.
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
