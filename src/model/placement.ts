import { catalog } from './catalog'
import { CEILING, FLOOR_END, LIMIT, PLAN_LEFT, PLAN_RIGHT, PLAN_TOP, STAIR_VOID, fromCm, type Point } from './plan'
import type { Item } from './types'

const tolerance = .00001
const radians = Math.PI / 180

function footprint(item: Item) {
  const angle = item.yawDeg * radians
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const u = { x: cos, z: sin }, v = { x: -sin, z: cos }
  const w = item.width / 2, d = item.depth / 2
  const circle = catalog[item.catalogId].footprint === 'circle'
  return { x: item.x, z: item.z, w, d, u, v, circle }
}

type Footprint = ReturnType<typeof footprint>
const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z
const projection = (shape: Footprint, axis: Point) => shape.w * Math.abs(dot(shape.u, axis)) + shape.d * Math.abs(dot(shape.v, axis))
const horizontal = { x: 1, z: 0 }, vertical = { x: 0, z: 1 }

function intersects(a: Footprint, b: Footprint): boolean {
  const delta = { x: a.x - b.x, z: a.z - b.z }
  if (a.circle && b.circle) return Math.hypot(delta.x, delta.z) < a.w + b.w - tolerance
  if (a.circle) {
    const dx = Math.max(0, Math.abs(dot(delta, b.u)) - b.w)
    const dz = Math.max(0, Math.abs(dot(delta, b.v)) - b.d)
    return Math.hypot(dx, dz) < a.w - tolerance
  }
  if (b.circle) return intersects(b, a)
  return [a.u, a.v, b.u, b.v].every(axis =>
    Math.abs(dot(delta, axis)) < projection(a, axis) + projection(b, axis) - tolerance)
}

export function onSlab(item: Item): boolean {
  const shape = footprint(item)
  const rx = shape.circle ? shape.w : projection(shape, horizontal)
  const rz = shape.circle ? shape.d : projection(shape, vertical)
  if (item.x - rx < PLAN_LEFT - tolerance || item.x + rx > PLAN_RIGHT + tolerance ||
      item.z - rz < PLAN_TOP - tolerance || item.z + rz > FLOOR_END[item.floor] + tolerance) return false
  if (item.floor === 'lower') return true
  return !intersects(shape, {
    x: (PLAN_LEFT + STAIR_VOID.right) / 2, z: (STAIR_VOID.top + STAIR_VOID.bottom) / 2,
    w: (STAIR_VOID.right - PLAN_LEFT) / 2, d: (STAIR_VOID.bottom - STAIR_VOID.top) / 2,
    u: horizontal, v: vertical, circle: false,
  })
}

export function placementError(item: Item): string | null {
  if (![item.x, item.z, item.yawDeg, item.width, item.depth, item.height].every(Number.isFinite)) return 'Enter finite numbers.'
  if (item.yawDeg < 0 || item.yawDeg >= 360) return 'Angle must be from 0° up to 360°.'
  if ([item.width, item.depth].some(size => size < LIMIT.min - tolerance || size > LIMIT.horizontalMax + tolerance)) {
    return 'Width or depth is outside the supported size range.'
  }
  if (item.height < LIMIT.min - tolerance || item.height > CEILING[item.floor] + tolerance) return 'Height must fit below the ceiling.'
  if (catalog[item.catalogId].footprint === 'circle' && item.width !== item.depth) return 'Round furniture needs equal width and depth.'
  return onSlab(item) ? null : 'Keep the item on the floor.'
}

export function nearbyPlacement(item: Item, otherItems: readonly Item[], widthCm: number): Item | undefined {
  return nearbyArrangement([item], otherItems, widthCm)?.[0]
}

// Translate all members together. Pieces of the same set may intentionally
// overlap (a chair tucked under a table), but each must fit on the floor.
export function nearbyArrangement(group: readonly Item[], otherItems: readonly Item[], widthCm: number) {
  const item = group[0]
  const others = otherItems.filter(other => other.floor === item.floor).map(footprint)
  let overlap: Item[] | undefined
  const consider = (x: number, z: number) => {
    const candidates = group.map(piece => ({ ...piece, x: x + (piece.x - item.x), z: z + (piece.z - item.z) }))
    let free = true
    for (const candidate of candidates) {
      if (!onSlab(candidate)) return
      const shape = footprint(candidate)
      for (const other of others) {
        if (Math.hypot(shape.x - other.x, shape.z - other.z) < tolerance) return
        if (free && intersects(shape, other)) free = false
      }
    }
    if (free) return candidates
    overlap ??= candidates
  }

  const x = Math.max(PLAN_LEFT, Math.min(PLAN_RIGHT, item.x))
  const z = Math.max(PLAN_TOP, Math.min(FLOOR_END[item.floor], item.z))
  const immediate = consider(x, z)
  if (immediate) return immediate
  const step = fromCm(10, widthCm)
  const offsets: [number, number, number][] = []
  for (let dx = Math.ceil((PLAN_LEFT - x) / step); dx <= (PLAN_RIGHT - x) / step; dx++) {
    for (let dz = Math.ceil((PLAN_TOP - z) / step); dz <= (FLOOR_END[item.floor] - z) / step; dz++) {
      if (dx || dz) offsets.push([dx, dz, dx * dx + dz * dz])
    }
  }
  offsets.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0])
  for (const [dx, dz, distance] of offsets) {
    if (overlap && distance > 15 ** 2) return overlap
    const candidate = consider(x + dx * step, z + dz * step)
    if (candidate) return candidate
  }
  return overlap
}
