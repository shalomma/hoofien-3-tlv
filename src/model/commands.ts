import { catalog, catalogMembers, defaultSize, type CatalogChoice } from './catalog'
import { ORIGINAL } from './original'
import { DEFAULT_WIDTH, MAX_WIDTH, MIN_WIDTH, fromCm, normalizeAngle, type Floor, type Point } from './plan'
import { nearbyArrangement, placementError } from './placement'
import { ORIGINAL_ID, type Design, type Item, type Library } from './types'

export const emptyLibrary = (): Library => ({ version: 1, activeId: ORIGINAL_ID, widthCm: DEFAULT_WIDTH, designs: [] })
export const nameKey = (name: string) => name.toLowerCase()

export function activeDesign(library: Library): Design {
  return library.designs.find(design => design.id === library.activeId) ?? ORIGINAL
}

export function designById(library: Library, id: string): Design {
  if (id === ORIGINAL_ID) return ORIGINAL
  const design = library.designs.find(candidate => candidate.id === id)
  if (!design) throw new Error('This design is no longer available.')
  return design
}

function editableDesign(library: Library, id: string): Design {
  if (id === ORIGINAL_ID) throw new Error('Create an editable copy of Original first.')
  return designById(library, id)
}

export function validName(name: string): boolean {
  const length = [...name].length
  return length >= 1 && length <= 60
}

function usedName(library: Library, name: string, skip?: string) {
  const key = nameKey(name)
  return key === nameKey(ORIGINAL.name) || library.designs.some(design => design.id !== skip && nameKey(design.name) === key)
}

export function cleanName(library: Library, rawName: string, skip?: string) {
  const name = rawName.trim()
  if (!validName(name)) throw new Error('Use a name with 1 to 60 characters.')
  if (usedName(library, name, skip)) throw new Error('A design with this name already exists.')
  return name
}

export function suggestedName(library: Library, source?: string, imported = false) {
  if (imported && source && !usedName(library, source)) return source
  for (let index = 1; ; index++) {
    const suffix = index === 1 ? ' copy' : ' copy ' + index
    const name = source ? [...source].slice(0, 60 - suffix.length).join('').trimEnd() + suffix : 'Design ' + index
    if (!usedName(library, name)) return name
  }
}

export function createDesign(library: Library, source: Design, rawName: string, id: string, now: string): Library {
  const name = cleanName(library, rawName)
  if (!id || id === ORIGINAL_ID || library.designs.some(design => design.id === id)) throw new Error('Design ID already exists.')
  const design = { id, name, updatedAt: now, items: source.items.map(item => ({ ...item })) }
  return { ...library, activeId: id, designs: [...library.designs, design] }
}

export function renameDesign(library: Library, id: string, rawName: string, now: string): Library {
  const design = editableDesign(library, id)
  const name = cleanName(library, rawName, id)
  if (name === design.name) return library
  return { ...library, designs: library.designs.map(current => current.id === id ? { ...current, name, updatedAt: now } : current) }
}

export function deleteDesign(library: Library, id: string): Library {
  editableDesign(library, id)
  return {
    ...library, activeId: library.activeId === id ? ORIGINAL_ID : library.activeId,
    designs: library.designs.filter(design => design.id !== id),
  }
}

export function activateDesign(library: Library, id: string): Library {
  designById(library, id)
  return id === library.activeId ? library : { ...library, activeId: id }
}

export function validWidth(width: number) {
  return Number.isInteger(width) && width >= MIN_WIDTH && width <= MAX_WIDTH
}

export function calibrate(library: Library, widthCm: number): Library {
  if (!validWidth(widthCm)) throw new Error('Enter a whole number between 250 and 700 cm.')
  return widthCm === library.widthCm ? library : { ...library, widthCm }
}

export type ItemEdit = (items: readonly Item[]) => readonly Item[]
type Patch = Partial<Pick<Item, 'x' | 'z' | 'width' | 'depth' | 'height' | 'color' | 'yawDeg'>>

export function commitItems(library: Library, edit: ItemEdit, now: string): Library {
  const design = editableDesign(library, library.activeId)
  const items = edit(design.items)
  if (items === design.items) return library
  return {
    ...library,
    designs: library.designs.map(current => current === design ? { ...current, items, updatedAt: now } : current),
  }
}

export function patchItem(items: readonly Item[], id: string, patch: Patch): readonly Item[] {
  const item = items.find(candidate => candidate.id === id)
  if (!item) throw new Error('Select an item first.')
  const next: Item = {
    ...item, ...patch,
    color: patch.color?.toLowerCase() ?? item.color,
    yawDeg: patch.yawDeg === undefined ? item.yawDeg : normalizeAngle(patch.yawDeg),
    ...(catalog[item.catalogId].footprint === 'circle' ? {
      width: patch.width ?? patch.depth ?? item.width, depth: patch.width ?? patch.depth ?? item.depth,
    } : {}),
  }
  const equal = (a: Item[keyof Item], b: Item[keyof Item]) =>
    typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b
  if (Object.entries(next).every(([key, value]) => equal(item[key as keyof Item], value))) return items
  if (!/^#[0-9a-f]{6}$/.test(next.color)) throw new Error('Use a six-digit hex color.')
  const error = placementError(next)
  if (error) throw new Error(error)
  return items.map(candidate => candidate === item ? next : candidate)
}

function withNewItems(items: readonly Item[], additions: readonly Item[], widthCm: number): readonly Item[] {
  if (additions.some(item => !item.id || items.some(candidate => candidate.id === item.id))) {
    throw new Error('Item ID already exists.')
  }
  const placed = nearbyArrangement(additions, items, widthCm)
  if (!placed) throw new Error('There is no place for this item on the floor at its current size.')
  for (const item of placed) {
    const error = placementError(item)
    if (error) throw new Error(error)
  }
  return [...items, ...placed]
}

export function addItem(items: readonly Item[], choice: CatalogChoice, floor: Floor, center: Point, widthCm: number, id: string) {
  const additions = catalogMembers(choice).map(({ catalogId, xCm, yawDeg }, index) => ({
    id: index ? id + '-' + index : id, catalogId, floor, yawDeg,
    x: center.x + fromCm(xCm, widthCm), z: center.z,
    ...defaultSize(catalogId, widthCm), color: catalog[catalogId].color,
  }))
  return withNewItems(items, additions, widthCm)
}

export function duplicateItem(items: readonly Item[], sourceId: string, widthCm: number, id: string) {
  const source = items.find(item => item.id === sourceId)
  if (!source) throw new Error('Select an item first.')
  const offset = fromCm(25, widthCm) / Math.SQRT2
  return withNewItems(items, [{ ...source, id, x: source.x + offset, z: source.z + offset }], widthCm)
}

export function removeItem(items: readonly Item[], id: string) {
  return items.some(item => item.id === id) ? items.filter(item => item.id !== id) : items
}
