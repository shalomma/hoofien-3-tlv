import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import {
  activateDesign, activeDesign, calibrate, commitItems, createDesign, deleteDesign,
  designById, emptyLibrary, renameDesign, type ItemEdit,
} from '../model/commands'
import { ORIGINAL } from '../model/original'
import type { Design, Item, Library } from '../model/types'
import { peek, read, write, type StorageAccess } from '../storage/local'

type Items = readonly Item[]
type SaveStatus =
  | { kind: 'ready' | 'saved' | 'stale' }
  | { kind: 'failed'; message: string }
  | { kind: 'recovery'; message: string; raw: string | null }

type State = {
  library: Library
  status: SaveStatus
  dirty: boolean
  selectedId: string | null
  past: readonly Items[]
  future: readonly Items[]
  select(id: string | null): void
  activate(id: string): void
  create(name: string, sourceId?: string): void
  importDesign(name: string, source: Design): void
  rename(id: string, name: string): void
  remove(id: string): void
  setWidth(width: number): void
  edit(command: ItemEdit): void
  undo(): void
  redo(): void
  externalChange(raw: string | null): void
  retry(): void
  reload(): void
  overwrite(): void
  reset(): void
}

type Options = {
  storage: StorageAccess
  id?: () => string
  time?: () => string
}

const blankHistory = { past: [], future: [], selectedId: null }
export const HISTORY_LIMIT = 50

export function createLibraryStore({ storage, id = () => crypto.randomUUID(), time = () => new Date().toISOString() }: Options) {
  const initial = read(storage)
  let loaded = initial.ok
  let stored = initial.raw

  function statusOf(result: ReturnType<typeof read>): SaveStatus {
    if (result.ok) return { kind: result.raw === null ? 'ready' : 'saved' }
    return { kind: 'recovery', message: result.message, raw: result.raw }
  }

  return createStore<State>((set, get) => {
    function persist(library: Library, force = false): boolean {
      const { status } = get()
      if (!force && (!loaded || status.kind === 'stale')) return false
      try {
        if (!force && peek(storage) !== stored) {
          set({ status: { kind: 'stale' } })
          return false
        }
        stored = write(storage, library)
        loaded = true
        set({ dirty: false, status: { kind: 'saved' } })
        return true
      } catch {
        if (loaded) set({ status: { kind: 'failed', message: 'The browser could not save changes. Storage may be unavailable or full.' } })
        else if (status.kind === 'recovery') {
          set({ status: { ...status, message: 'The browser could not reset storage. ' + status.message } })
        }
        return false
      }
    }

    function change(library: Library, history?: Partial<State>) {
      const state = get()
      if (library === state.library) return
      const selection = activeDesign(library).items.some(item => item.id === state.selectedId) ? state.selectedId : null
      const next = library.activeId !== state.library.activeId ? blankHistory : { selectedId: selection, ...history }
      set({ ...next, library, dirty: true })
      persist(library)
    }

    function newDesign(name: string, source: Design) {
      change(createDesign(get().library, source, name, id(), time()))
    }

    return {
      library: initial.ok ? initial.library : emptyLibrary(),
      status: statusOf(initial),
      dirty: false,
      ...blankHistory,
      select: selectedId => set({ selectedId }),
      activate: designId => change(activateDesign(get().library, designId)),
      create: (name, source) => newDesign(name, source ? designById(get().library, source) : ORIGINAL),
      importDesign: newDesign,
      rename: (designId, name) => change(renameDesign(get().library, designId, name, time())),
      remove: designId => change(deleteDesign(get().library, designId)),
      setWidth: width => change(calibrate(get().library, width)),
      edit(command) {
        const { library, past } = get()
        const previous = activeDesign(library).items
        change(commitItems(library, command, time()), { past: [...past, previous].slice(-HISTORY_LIMIT), future: [] })
      },
      undo() {
        const { library, past, future } = get()
        const previous = past.at(-1)
        if (!previous) return
        change(commitItems(library, () => previous, time()), {
          past: past.slice(0, -1), future: [activeDesign(library).items, ...future],
        })
      },
      redo() {
        const { library, past, future } = get()
        if (!future.length) return
        change(commitItems(library, () => future[0], time()), {
          past: [...past, activeDesign(library).items], future: future.slice(1),
        })
      },
      externalChange(raw) {
        const { status } = get()
        if (!loaded) {
          if (status.kind === 'recovery' && raw !== null) set({ status: { ...status, raw } })
        } else if (raw !== stored) {
          set({ status: { kind: 'stale' } })
        }
      },
      retry: () => { if (get().dirty) persist(get().library) },
      reload() {
        const result = read(storage)
        loaded = result.ok
        stored = result.raw
        if (result.ok) set({ ...blankHistory, library: result.library, status: statusOf(result), dirty: false })
        else set({ status: statusOf(result) })
      },
      overwrite: () => {
        if (loaded && get().status.kind === 'stale') persist(get().library, true)
      },
      reset() {
        if (get().status.kind !== 'recovery') return
        const library = emptyLibrary()
        if (persist(library, true)) set({ ...blankHistory, library })
      },
    }
  })
}

export const libraryStore = createLibraryStore({ storage: () => window.localStorage })
export const useLibrary = <T>(select: (state: State) => T) => useStore(libraryStore, select)
