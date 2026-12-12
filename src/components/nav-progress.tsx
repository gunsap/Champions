"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** If a tapped page hasn't appeared after this long, load it the old-fashioned way. */
const WATCHDOG_MS = 8000;

/**
 * A thin bar across the top that starts the moment a link is tapped and stops when the
 * new page is on screen, so a slow mobile connection never looks like a frozen app.
 *
 * It is also a safety net. On iPhone, the home-screen app can leave an in-app page
 * request hanging for ever (for example when iOS pauses the app mid-request). If the
 * page hasn't arrived after a few seconds, or the app comes back to the foreground
 * with a tap still pending, it does a full page load of the tapped link instead.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [active, setActive] = useState(false);
  const pending = useRef<{ href: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  // The bar stops when the address changes. The safety net stays armed: the address can
  // change while the page itself is still loading (the grey placeholder screen).
  useEffect(() => { setActive(false); }, [pathname, search]);

  useEffect(() => {
    const stillLoading = (href: string) =>
      location.href.split("#")[0] !== href.split("#")[0] || !!document.querySelector("[data-page-loading]");
    const check = () => {
      const href = pending.current?.href;
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = null;
      setActive(false);
      if (href && stillLoading(href)) window.location.assign(href);
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = { href: url.href, timer: setTimeout(check, WATCHDOG_MS) };
      setActive(true);
    };
    const onVisible = () => { if (document.visibilityState === "visible" && pending.current) check(); };
    document.addEventListener("click", onClick, true); // capture: before Next.js handles the tap
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("visibilitychange", onVisible);
      if (pending.current) clearTimeout(pending.current.timer);
    };
  }, []);

  return (
    <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0"}`}>
      {active && <div className="nav-progress h-full w-1/3 bg-brand" />}
    </div>
  );
}
