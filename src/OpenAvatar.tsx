import { Avatar } from './TrainerCard';

// Avatar avec, si l'AAI est ouvert aux missions de formation, un anneau vert et un bandeau courbe
// (à la manière du « #OPENTOWORK » de LinkedIn).
export function OpenAvatar({ name, photo, size = 56, open, label }: { name: string; photo?: string | null; size?: number; open?: boolean; label: string }) {
  if (!open) return <Avatar name={name} photo={photo} size={size} />;
  const box = size + 8;
  const r = size / 2 + 1;
  const c = box / 2;
  const id = `ow-${Math.round(Math.random() * 1e9)}`;
  return (
    <span className="open-avatar" style={{ width: box, height: box }} title={label}>
      <Avatar name={name} photo={photo} size={size} />
      <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} aria-hidden="true">
        <defs>
          <path id={id} d={`M ${c - r + 3} ${c} A ${r - 3} ${r - 3} 0 0 0 ${c + r - 3} ${c}`} />
        </defs>
        <circle cx={c} cy={c} r={r} fill="none" stroke="#2f9e5a" strokeWidth="4" />
        <path d={`M ${c - r} ${c + 2} A ${r} ${r} 0 0 0 ${c + r} ${c + 2}`} fill="none" stroke="#2f9e5a" strokeWidth={size * 0.2} strokeLinecap="round" />
        <text fontSize={Math.max(6, size * 0.12)} fontWeight="800" fill="#fff" letterSpacing="0.3">
          <textPath href={`#${id}`} startOffset="50%" textAnchor="middle">{label}</textPath>
        </text>
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}
