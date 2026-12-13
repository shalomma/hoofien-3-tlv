import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { activeDesign, addItem, cleanName, duplicateItem, patchItem, removeItem, suggestedName } from '../../src/model/commands'
import { ORIGINAL } from '../../src/model/original'
import { createLibraryStore, HISTORY_LIMIT } from '../../src/store/library'
import { decodeExport, decodeLibrary, encodeExport } from '../../src/storage/codec'

const fixture = readFileSync(new URL('../fixtures/design-v1.json', import.meta.url), 'utf8')
const sofa = ORIGINAL.items.find(item => item.id === 'lower-sofa')!
const bench = ORIGINAL.items.find(item => item.id === 'upper-pink-room-bench')!

function memory(raw: string | null = null) {
  let unique = 0
  let writes = 0
  let blocked = false
  let quota = false
  const storage = () => {
    if (blocked) throw new Error('denied')
    return {
      getItem: () => raw,
      setItem: (_key: string, value: string) => {
        if (quota) throw new Error('quota')
        raw = value
        writes++
      },
    }
  }
  const options = { storage, id: () => 'id-' + ++unique, time: () => new Date(1_000 * (unique + writes)).toISOString() }
  const store = createLibraryStore(options)
  const state = store.getState
  return {
    state, options,
    raw: () => raw,
    writes: () => writes,
    quota: (value: boolean) => { quota = value },
    set: (value: string | null) => { raw = value },
    block: (value: boolean) => { blocked = value },
  }
}

describe('design and item commands', () => {
  it('protects frozen Original and deep copies user designs with scoped item IDs', () => {
    const { state } = memory()
    expect(Object.isFrozen(ORIGINAL.items) && Object.isFrozen(sofa)).toBe(true)
    expect(() => state().edit(items => removeItem(items, sofa.id))).toThrow(/editable copy/)
    state().create('  Design 1  ')
    const source = activeDesign(state().library)
    expect(source.items.find(item => item.id === sofa.id)).not.toBe(sofa)
    state().create(suggestedName(state().library, source.name), source.id)
    state().edit(items => patchItem(items, sofa.id, { color: '#AABBCC' }))
    const copy = activeDesign(state().library)
    expect(copy.id).not.toBe(source.id)
    expect(copy.items.find(item => item.id === sofa.id)?.color).toBe('#aabbcc')
    expect(source.items.find(item => item.id === sofa.id)?.color).toBe(sofa.color)
    expect(copy.items.find(item => item.id === 'lower-armchair-1')?.color).toBe('#b35439')
    expect(() => cleanName(state().library, 'DESIGN 1')).toThrow(/already exists/)
    expect(() => state().rename(source.id, 'original')).toThrow(/already exists/)
    expect(() => state().remove(ORIGINAL.id)).toThrow(/editable copy/)
  })

  it('skips no-op commands, shares history across floor edits, and drops redo after a new edit', () => {
    const { state, writes } = memory()
    state().create('Design 1')
    const originalTimestamp = activeDesign(state().library).updatedAt
    state().edit(items => patchItem(items, sofa.id, { x: sofa.x }))
    expect(writes()).toBe(1)
    expect(state().past).toHaveLength(0)
    expect(activeDesign(state().library).updatedAt).toBe(originalTimestamp)
    state().edit(items => patchItem(items, sofa.id, { x: sofa.x - 15 }))
    state().edit(items => patchItem(items, bench.id, { z: bench.z + 16 }))
    state().undo()
    expect(activeDesign(state().library).items.find(item => item.id === bench.id)?.z).toBe(bench.z)
    state().undo()
    expect(activeDesign(state().library).items.find(item => item.id === sofa.id)?.x).toBe(sofa.x)
    state().redo()
    expect(activeDesign(state().library).items.find(item => item.id === sofa.id)?.x).toBe(sofa.x - 15)
    state().edit(items => patchItem(items, sofa.id, { x: sofa.x - 20 }))
    expect(state().future).toHaveLength(0)
    for (let i = 0; i < 55; i++) state().edit(items => patchItem(items, sofa.id, { x: sofa.x - 22 - i }))
    expect(state().past).toHaveLength(HISTORY_LIMIT)
    const id = state().library.activeId
    const modified = activeDesign(state().library).updatedAt
    state().activate(ORIGINAL.id)
    state().activate(id)
    expect(state().past).toHaveLength(0)
    expect(activeDesign(state().library).updatedAt).toBe(modified)
  })

  it('adds and duplicates with caller-supplied fresh IDs, and clears selection when removed', () => {
    const { state } = memory()
    state().create('Design 1')
    state().edit(items => addItem(items, 'round-rug', 'lower', { x: 200, z: 720 }, 420, 'new-rug'))
    state().edit(items => duplicateItem(items, 'new-rug', 420, 'another-rug'))
    state().select('another-rug')
    state().edit(items => removeItem(items, 'another-rug'))
    expect(state().selectedId).toBeNull()
    state().undo()
    expect(activeDesign(state().library).items.at(-1)?.id).toBe('another-rug')
    expect(() => state().edit(items => duplicateItem(items, 'new-rug', 420, 'another-rug'))).toThrow(/already exists/)
  })
})

describe('local saves', () => {
  it('round-trips the checked-in v1 fixture, active ID and calibration', () => {
    const loaded = decodeExport(fixture)
    const { state, options } = memory()
    state().setWidth(460)
    state().importDesign(loaded.design.name, loaded.design)
    const next = createLibraryStore(options).getState()
    expect(next.library).toEqual(state().library)
    expect(next.library.widthCm).toBe(460)
    expect(activeDesign(next.library).items.map(item => item.floor)).toEqual(['lower', 'upper'])
    expect(activeDesign(next.library).items).toEqual(loaded.design.items)
    expect(suggestedName(next.library, loaded.design.name, true)).toBe('Fixture layout copy')
    expect(next.past).toHaveLength(0)
    expect(decodeExport(encodeExport(ORIGINAL, 440)).design).toEqual(ORIGINAL)
  })

  it('rejects corrupt data and reconstructs known fields', () => {
    expect(() => decodeExport('}')).toThrow(/JSON/)
    const corrupted = () => JSON.parse(fixture)
    const wrongVersion = corrupted(); wrongVersion.version = 2
    expect(() => decodeExport(JSON.stringify(wrongVersion))).toThrow(/version/)
    const wrongCatalog = corrupted(); wrongCatalog.design.items[0].catalogId = 'prototype'
    expect(() => decodeExport(JSON.stringify(wrongCatalog))).toThrow(/unknown furniture/)
    const dupe = corrupted(); dupe.design.items.push(dupe.design.items[0])
    expect(() => decodeExport(JSON.stringify(dupe))).toThrow(/Duplicate item/)
    const wrongNumber = corrupted(); wrongNumber.design.items[0].width = '32'
    expect(() => decodeExport(JSON.stringify(wrongNumber))).toThrow(/finite/)
    const wrongDate = corrupted(); wrongDate.design.updatedAt = '2026-02-30T10:00:00Z'
    expect(() => decodeExport(JSON.stringify(wrongDate))).toThrow(/time is invalid/)
    const extra = corrupted(); extra.design.items[0].hidden = true
    expect(decodeExport(JSON.stringify(extra)).design.items[0]).not.toHaveProperty('hidden')
    expect(decodeLibrary('{"version":1,"activeId":"deleted","widthCm":420,"designs":[]}').activeId).toBe(ORIGINAL.id)
  })

  it('preserves unreadable data until reset and supports an inaccessible storage provider', () => {
    const { state, raw, options, block, writes } = memory('bad or newer data')
    state().create('Temporary copy')
    expect(raw()).toBe('bad or newer data')
    expect(state().status).toMatchObject({ kind: 'recovery', raw: 'bad or newer data' })
    state().overwrite()
    expect(writes()).toBe(0)
    state().reset()
    expect(state().status).toEqual({ kind: 'saved' })
    expect(state().library.designs).toHaveLength(0)
    block(true)
    expect(createLibraryStore(options).getState().status).toMatchObject({ kind: 'recovery', raw: null })
  })

  it('retains the latest memory changes during quota failure and retries the whole library', () => {
    const { state, quota, raw } = memory()
    quota(true)
    state().create('Replay')
    state().edit(items => removeItem(items, bench.id))
    expect(state().dirty).toBe(true)
    expect(state().status.kind).toBe('failed')
    expect(raw()).toBeNull()
    quota(false)
    state().retry()
    expect(state().dirty).toBe(false)
    expect(decodeLibrary(raw()!)).toEqual(state().library)
  })

  it('pauses writes on stale tabs before or after a storage event', () => {
    const { state, options, writes, raw } = memory()
    state().create('First tab')
    const second = createLibraryStore(options).getState
    second().create('Other tab')
    state().externalChange(raw())
    state().rename(state().library.activeId, 'In memory')
    expect(state().status.kind).toBe('stale')
    expect(writes()).toBe(2)
    state().overwrite()
    expect(writes()).toBe(3)
    second().rename(second().library.activeId, 'Queued storage event')
    expect(second().status.kind).toBe('stale')
    second().reload()
    expect(activeDesign(second().library).name).toBe('In memory')
  })
})
