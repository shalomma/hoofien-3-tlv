import { catalog, type CatalogId } from '../model/catalog'
import { nameKey, validName, validWidth } from '../model/commands'
import { placementError } from '../model/placement'
import { ORIGINAL_ID, type Design, type DesignExport, type Item, type Library } from '../model/types'

export const APARTMENT = 'hoofien-3-tlv'

function object(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(label + ' must be an object.')
  return value as Record<string, unknown>
}

function array(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(label + ' must be an array.')
  return value
}

function id(value: unknown, label: string) {
  if (typeof value !== 'string' || !value || value.trim() !== value) throw new Error(label + ' needs a nonempty ID.')
  return value
}

function number(value: unknown, label: string) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(label + ' must be a finite number.')
  return value
}

function parse(raw: string) {
  try {
    return JSON.parse(raw) as unknown
  } catch {
    throw new Error('The data could not be read as JSON.')
  }
}

function envelope(data: unknown) {
  const record = object(data, 'Saved data')
  if (record.version !== 1) throw new Error('This file or save uses an unsupported version.')
  const widthCm = number(record.widthCm, 'Living room width')
  if (!validWidth(widthCm)) throw new Error('Living room width must be a whole number between 250 and 700 cm.')
  return { record, widthCm }
}

function readItem(value: unknown, index: number): Item {
  const label = 'Item ' + (index + 1)
  const data = object(value, label)
  const itemId = id(data.id, label)
  const { floor, color, catalogId } = data
  if (floor !== 'lower' && floor !== 'upper') throw new Error(label + ' must be on the lower or upper floor.')
  if (typeof catalogId !== 'string' || !Object.hasOwn(catalog, catalogId)) throw new Error(label + ' uses an unknown furniture type.')
  if (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color)) throw new Error(label + ' needs a six-digit hex color.')
  const item = {
    id: itemId, catalogId: catalogId as CatalogId, floor, color: color.toLowerCase(),
    x: number(data.x, label + ' X'),
    z: number(data.z, label + ' Z'),
    width: number(data.width, label + ' width'),
    depth: number(data.depth, label + ' depth'),
    height: number(data.height, label + ' height'),
    yawDeg: number(data.yawDeg, label + ' angle'),
  } satisfies Item
  const problem = placementError(item)
  if (problem) throw new Error(label + '. ' + problem)
  return item
}

function unique<T>(values: readonly T[], kind: string) {
  if (new Set(values).size !== values.length) throw new Error('Duplicate ' + kind + '.')
}

function timestamp(value: unknown) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(value)) {
    throw new Error('Use an ISO UTC modification time.')
  }
  const date = new Date(value)
  const fraction = (value.split('.')[1] ?? '').slice(0, -1).padEnd(3, '0')
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value.slice(0, 19) + '.' + fraction + 'Z') {
    throw new Error('The modification time is invalid.')
  }
  return date.toISOString()
}

function readDesign(value: unknown): Design {
  const data = object(value, 'Design')
  const designId = id(data.id, 'Design')
  const name = typeof data.name === 'string' ? data.name.trim() : ''
  if (!validName(name)) throw new Error('Use a design name with 1 to 60 characters.')
  const updatedAt = timestamp(data.updatedAt)
  const items = array(data.items, 'Furniture').map(readItem)
  unique(items.map(item => item.id), 'item IDs')
  return { id: designId, name, updatedAt, items }
}

export function decodeLibrary(raw: string): Library {
  const { record, widthCm } = envelope(parse(raw))
  const requested = id(record.activeId, 'Active design')
  const designs = array(record.designs, 'Designs').map(readDesign)
  unique([ORIGINAL_ID, ...designs.map(design => design.id)], 'design IDs')
  unique([ORIGINAL_ID, ...designs.map(design => nameKey(design.name))], 'design names')
  const activeId = designs.some(design => design.id === requested) ? requested : ORIGINAL_ID
  return { version: 1, activeId, widthCm, designs }
}

export function decodeExport(raw: string): DesignExport {
  const { record, widthCm } = envelope(parse(raw))
  if (record.apartment !== APARTMENT) throw new Error('Choose a design exported from this apartment.')
  return { version: 1, apartment: APARTMENT, widthCm, design: readDesign(record.design) }
}

export function encodeExport(design: Design, widthCm: number) {
  const document: DesignExport = { version: 1, apartment: APARTMENT, widthCm, design }
  return JSON.stringify(document, null, 2)
}
