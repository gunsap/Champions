"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./icons";

const ITEMS: { href: string; label: string; icon: IconName }[] = [
  { href: "/", label: "Home", icon: "home" },
  { href: "/members", label: "Members", icon: "users" },
  { href: "/matches", label: "Matches", icon: "match" },
  { href: "/one-to-one", label: "One-to-One", icon: "cal" },
  { href: "/business", label: "My Business", icon: "brief" },
];

export function BottomNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-xl px-1 pt-1">
        {ITEMS.map((it) => {
          const active = it.href === "/" ? path === "/" : path.startsWith(it.href) || (it.href === "/business" && path.startsWith("/admin")) || (it.href === "/members" && (path.startsWith("/gives") || path.startsWith("/asks")));
          return (
            <Link key={it.href} href={it.href} aria-current={active ? "page" : undefined}
              className={`flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] ${active ? "font-bold text-brand" : "font-medium text-mute"}`}>
              <Icon name={it.icon} strokeWidth={active ? 2.1 : 1.8} />
              <span>{it.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
