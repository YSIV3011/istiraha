import type { ComponentType } from 'react'

/** Dashboard sections that later features fill in, in this order. */
export const SLOT_ORDER = ['stock', 'plan', 'votes', 'orders', 'report'] as const
export type SlotName = (typeof SLOT_ORDER)[number]

const slots = new Map<SlotName, ComponentType>()

export function registerDashboardSlot(name: SlotName, Component: ComponentType) {
  slots.set(name, Component)
}

export function DashboardSlot({ name }: { name: SlotName }) {
  const C = slots.get(name)
  return C ? <C /> : null
}
