import Link from "@/components/link";

export function Tabs({ items, active }: { items: { href: string; label: string; count?: number }[]; active: string }) {
  return (
    <nav className="flex gap-1 rounded-2xl bg-[#ECEEF2] p-1" aria-label="Sections">
      {items.map((it) => {
        const on = it.href === active;
        return (
          <Link key={it.href} href={it.href} aria-current={on ? "page" : undefined}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-[13px] ${on ? "bg-white font-bold text-ink shadow-sm" : "font-semibold text-mute"}`}>
            {it.label}{it.count ? <span className={`rounded-full px-1.5 text-[11px] ${on ? "bg-brand text-white" : "bg-white text-mute"}`}>{it.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
