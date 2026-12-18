interface BrandLogoProps {
  compact?: boolean;
}

export function BrandLogo({ compact = false }: BrandLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={compact ? 28 : 32}
        height={compact ? 28 : 32}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="etcGradOuter" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="100%" stopColor="#22d3ee" />
          </linearGradient>
          <linearGradient id="etcGradInner" x1="8" y1="6" x2="28" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67e8f9" />
            <stop offset="100%" stopColor="#3b82f6" />
          </linearGradient>
        </defs>
        <path
          d="M18 2L32 10V26L18 34L4 26V10L18 2Z"
          fill="#071024"
          stroke="url(#etcGradOuter)"
          strokeWidth="2.2"
        />
        <path
          d="M20.5 8.5L11.5 19.5H17.5L15.5 27.5L24.5 16.5H18.5L20.5 8.5Z"
          fill="url(#etcGradInner)"
        />
      </svg>
      <span
        className={`font-display font-bold tracking-tight text-white ${
          compact ? 'text-base' : 'text-lg'
        }`}
      >
        ETC <span className="text-cyan-400">RECARGA</span>
      </span>
    </span>
  );
}
