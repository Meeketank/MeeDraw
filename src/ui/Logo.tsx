export function Mark({ size = 28, mono = false, cls = '' }: { size?: number; mono?: boolean; cls?: string }) {
  return <svg className={cls} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="16" fill={mono ? 'currentColor' : '#4f46e5'} />
    <path className="path" d="M14 46V20l18 16 18-16v26" fill="none" stroke={mono ? 'var(--bg)' : '#fff'} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="14" cy="20" r="5" fill={mono ? 'var(--bg)' : '#22d3ee'} /><circle cx="50" cy="20" r="5" fill={mono ? 'var(--bg)' : '#22d3ee'} /><circle cx="32" cy="36" r="5" fill={mono ? 'var(--bg)' : '#fff'} />
  </svg>
}
export const Logo = ({ size = 28 }: { size?: number }) => <span className="brand"><Mark size={size} />MeeDraw</span>
