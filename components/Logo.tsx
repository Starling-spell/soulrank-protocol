// SoulRank brand mark — a "soul core" orbited by a reputation node.
// Reused in the navbar, docs, and anywhere the logo appears.

export function SoulRankMark({ size = 36, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id="srm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b5cf6" />
          <stop offset="55%" stopColor="#6d8bff" />
          <stop offset="100%" stopColor="#22d3ee" />
        </linearGradient>
        <radialGradient id="srm-c" cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#a5b4fc" />
          <stop offset="100%" stopColor="#22d3ee" />
        </radialGradient>
      </defs>
      <rect x="3" y="3" width="58" height="58" rx="17" fill="url(#srm-g)" />
      <rect x="3" y="3" width="58" height="58" rx="17" fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
      <ellipse cx="32" cy="32" rx="20" ry="9" fill="none" stroke="#05060f" strokeWidth="2.4" opacity="0.55" transform="rotate(-28 32 32)" />
      <circle cx="32" cy="31" r="11" fill="url(#srm-c)" />
      <circle cx="32" cy="31" r="11" fill="none" stroke="#05060f" strokeWidth="2" />
      <circle cx="49" cy="22" r="3.6" fill="#ffffff" />
    </svg>
  );
}

export function SoulRankWordmark({ size = 36 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <SoulRankMark size={size} />
      <span className="leading-tight">
        <span className="block text-sm font-black tracking-tight text-white">SoulRank</span>
        <span className="block text-[10px] font-semibold uppercase tracking-[0.18em] text-[#97a0c6]">Protocol</span>
      </span>
    </span>
  );
}
