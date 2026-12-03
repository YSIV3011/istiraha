import type { CSSProperties } from 'react'
import './Avatar.css'

export type Ring = 'owed' | 'accent' | 'owe' | 'warn' | 'none'

/** A member's emoji in a circle. The ring carries status colour; callers always pair it with words. */
export default function Avatar({ emoji, ring = 'none', dim = false, size = 52 }: { emoji: string; ring?: Ring; dim?: boolean; size?: number }) {
  const style = { '--avatar-size': `${size}px` } as CSSProperties
  return <span className={`avatar ring-${ring}${dim ? ' dim' : ''}`} style={style} aria-hidden="true">{emoji}</span>
}
