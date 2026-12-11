/** Brand mark: an olive rounded square with a route line ending at a peach pin. */
export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <rect x="1" y="1" width="38" height="38" rx="11" fill="var(--olive-dark)" />
      <path d="M11 29 C 15 22, 19 27, 22 22 S 26 15, 29 12" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
      <circle cx="11" cy="29" r="2.6" fill="#ffffff" />
      <circle cx="29" cy="12" r="3.6" fill="var(--peach)" stroke="#ffffff" strokeWidth="1.5" />
    </svg>
  );
}
