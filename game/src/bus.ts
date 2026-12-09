// Tiny event bus between the Phaser world and the React UI.
import type { NpcId } from './content'

export type GameEvent =
  | { type: 'open-console'; tab?: ConsoleTab }
  | { type: 'talk'; npc: NpcId }
  | { type: 'coffee' }
  | { type: 'prompt'; text: string | null }

export type ConsoleTab = 'queue' | 'binder' | 'lab' | 'assess' | 'career' | 'settings'

type Handler = (e: GameEvent) => void
const handlers = new Set<Handler>()

export const bus = {
  emit(e: GameEvent) {
    handlers.forEach((h) => h(e))
  },
  on(h: Handler) {
    handlers.add(h)
    return () => {
      handlers.delete(h)
    }
  },
}

/** React sets this while an overlay is open so the player stops walking. */
export const inputLock = { locked: false }
