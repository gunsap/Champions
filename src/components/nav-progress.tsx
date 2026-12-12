"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * A thin bar across the top that starts the moment a link is tapped and stops when the
 * new page is on screen, so a slow mobile connection never looks like a frozen app.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [active, setActive] = useState(false);

  useEffect(() => { setActive(false); }, [pathname, search]);

  useEffect(() => {
    let safety: ReturnType<typeof setTimeout> | undefined;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      setActive(true);
      clearTimeout(safety);
      safety = setTimeout(() => setActive(false), 20000);
    };
    document.addEventListener("click", onClick, true); // capture: before Next.js handles the tap
    return () => { document.removeEventListener("click", onClick, true); clearTimeout(safety); };
  }, []);

  return (
    <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0"}`}>
      {active && <div className="nav-progress h-full w-1/3 bg-brand" />}
    </div>
  );
}
