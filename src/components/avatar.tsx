export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
}

export function Avatar({ memberId, name, hasPhoto, size = 48, radius = 12, version }: {
  memberId: number; name: string; hasPhoto: boolean; size?: number; radius?: number; version?: string | number | null;
}) {
  const style = { width: size, height: size, borderRadius: radius };
  if (!hasPhoto) {
    return (
      <div style={{ ...style, fontSize: size * 0.36 }} className="flex flex-none items-center justify-center bg-navy font-display font-bold text-white" aria-label={name}>
        {initials(name)}
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/photo/${memberId}${version ? `?v=${version}` : ""}`} alt={name} style={style} className="flex-none object-cover" loading="lazy" />;
}
