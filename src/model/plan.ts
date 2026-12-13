export type Floor = 'lower' | 'upper'
export type Point = { x: number; z: number }

export const DEFAULT_WIDTH = 420
export const MIN_WIDTH = 250
export const MAX_WIDTH = 700
export const PLAN_WIDTH = 396
export const UPPER_OFFSET = 511
export const PLAN_CENTER = { x: 281, z: 738 }
export const PLAN_LEFT = 83
export const PLAN_RIGHT = PLAN_LEFT + PLAN_WIDTH
export const PLAN_TOP = 128
export const STAIR_VOID = { right: PLAN_LEFT + 78, top: 796, bottom: 1058 }
export const FLOOR_END: Record<Floor, number> = { lower: 1238, upper: 1347 }
export const CEILING: Record<Floor, number> = { lower: 244 * PLAN_WIDTH / DEFAULT_WIDTH, upper: 247 * PLAN_WIDTH / DEFAULT_WIDTH }
export const LIMIT = { min: .1, horizontalMax: 1500 }

export function slabs(floor: Floor) {
  const rect = (x: number, z: number, right: number, bottom: number) => ({ x, z, width: right - x, depth: bottom - z })
  return floor === 'lower' ? [rect(PLAN_LEFT, PLAN_TOP, PLAN_RIGHT, FLOOR_END.lower)] : [
    rect(PLAN_LEFT, PLAN_TOP, PLAN_RIGHT, STAIR_VOID.top),
    rect(STAIR_VOID.right, STAIR_VOID.top, PLAN_RIGHT, STAIR_VOID.bottom),
    rect(PLAN_LEFT, STAIR_VOID.bottom, PLAN_RIGHT, FLOOR_END.upper),
  ]
}

export function fromAuthoredX(x: number, floor: Floor) {
  return floor === 'upper' ? x - UPPER_OFFSET : x
}

export const scaleFor = (widthCm: number) => widthCm / DEFAULT_WIDTH
export const toCm = (units: number, widthCm = DEFAULT_WIDTH) => units * widthCm / PLAN_WIDTH
export const fromCm = (cm: number, widthCm = DEFAULT_WIDTH) => cm * PLAN_WIDTH / widthCm
export const normalizeAngle = (degrees: number) => ((degrees % 360) + 360) % 360
export const rotationY = (degrees: number) => -degrees * Math.PI / 180

function scaleAround(point: Point, scale: number): Point {
  return {
    x: PLAN_CENTER.x + (point.x - PLAN_CENTER.x) * scale,
    z: PLAN_CENTER.z + (point.z - PLAN_CENTER.z) * scale,
  }
}

export const toWorld = (point: Point, widthCm: number) => ({ ...point, ...scaleAround(point, scaleFor(widthCm)) })
export const fromWorld = (point: Point, widthCm: number) => ({ ...point, ...scaleAround(point, 1 / scaleFor(widthCm)) })
