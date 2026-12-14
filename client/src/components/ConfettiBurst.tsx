import type { CSSProperties } from 'react'

interface ConfettiPieceStyle extends CSSProperties {
  '--confetti-left': string
  '--confetti-delay': string
  '--confetti-duration': string
  '--confetti-drift': string
  '--confetti-spin': string
  '--confetti-color': string
}

const PIECE_COUNT = 36
const COLORS = [
  'var(--color-confetti-red)',
  'var(--color-confetti-gold)',
  'var(--color-confetti-green)',
  'var(--color-confetti-blue)',
  'var(--color-confetti-cream)',
]

// Spread values with fixed steps instead of Math.random so every render matches.
const PIECES: ConfettiPieceStyle[] = Array.from({ length: PIECE_COUNT }, (_, index) => ({
  '--confetti-left': `${(index * 37) % 100}%`,
  '--confetti-delay': `${(index % 9) * 110}ms`,
  '--confetti-duration': `${2600 + ((index * 53) % 1400)}ms`,
  '--confetti-drift': `${((index * 29) % 120) - 60}px`,
  '--confetti-spin': `${index % 2 === 0 ? 540 : -540}deg`,
  '--confetti-color': COLORS[index % COLORS.length],
}))

export const ConfettiBurst = () => (
  <div className="confetti" aria-hidden="true">
    {PIECES.map((style, index) => (
      <span
        key={index}
        className={index % 3 === 0 ? 'confetti-piece confetti-ribbon' : 'confetti-piece'}
        style={style}
      />
    ))}
  </div>
)
