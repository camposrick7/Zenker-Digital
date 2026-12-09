import { useId } from 'react'

/** Monograma Z — recriado em vetor a partir da identidade oficial. */
export function ZMark({ size = 36, className = '', title }) {
  const uid = useId().replace(/:/g, '')
  return (
    <svg
      className={className}
      width={size}
      height={(size * 360) / 500}
      viewBox="0 0 500 360"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={`zs-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset=".45" stopColor="#C9C7D6" />
          <stop offset=".7" stopColor="#F2F1F8" />
          <stop offset="1" stopColor="#8E8BA3" />
        </linearGradient>
        <linearGradient id={`zp-${uid}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#7A22F5" />
          <stop offset=".6" stopColor="#B36AFF" />
          <stop offset="1" stopColor="#E3B8FF" />
        </linearGradient>
      </defs>
      <polygon
        points="8,0 492,0 228,282 448,282 500,360 0,360 404,72 64,72"
        fill={`url(#zs-${uid})`}
      />
      <path d="M0 360 L404 72 L432 72 C 300 150, 170 250, 112 360 Z" fill={`url(#zp-${uid})`} />
      <path d="M112 360 C 170 250, 300 150, 432 72" fill="none" stroke="#08080C" strokeWidth="9" />
    </svg>
  )
}

export default function Logo({ compact = false }) {
  return (
    <span className="logo">
      <ZMark size={34} />
      {!compact && (
        <span className="logo__text">
          <span className="logo__name">ZENKER</span>
          <span className="logo__tag">Digital Studio</span>
        </span>
      )}
    </span>
  )
}
