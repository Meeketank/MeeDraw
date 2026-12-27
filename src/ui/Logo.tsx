// Mark: a cube whose left half is hand sketched and right half is solid. Idea becomes structure.
export function Mark({ size = 28, mono = false, cls = '' }: { size?: number; mono?: boolean; cls?: string }) {
  const fg = mono ? 'var(--bg)' : '#fff'
  return <svg className={cls} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="16" fill={mono ? 'currentColor' : '#4f46e5'} />
    <polygon points="32,32 52,21 52,43 32,54" fill={mono ? fg : '#22d3ee'} fillOpacity={mono ? 0.35 : 0.9} />
    <g fill="none" stroke={fg} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M32 10 L52 21 L52 43 L32 54 M32 32 L52 21 M32 32 L32 54" />
      <path className="path" strokeWidth="2.6" d="M32 10 Q26 11.5 22 14.5 T12.4 20.6 Q11 27 12.6 32 T11.8 43.4 Q20 47 24 50 T31.6 54 M32 32 Q25 28 20 25.6 T12.6 21 M32 10.6 Q33.4 20 31.6 26 T32.2 32" strokeDasharray="0" />
    </g>
    <circle cx="32" cy="32" r="3" fill={fg} /></svg>
}
export const Logo = ({ size = 28 }: { size?: number }) => <span className="brand"><Mark size={size} />MeeDraw</span>
