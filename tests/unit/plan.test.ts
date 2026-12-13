import { describe, expect, it } from 'vitest'
import { ORIGINAL } from '../../src/model/original'
import { fromAuthoredX, fromCm, fromWorld, rotationY, toCm, toWorld } from '../../src/model/plan'
import { nearbyPlacement, onSlab, placementError } from '../../src/model/placement'

const sofa = ORIGINAL.items.find(item => item.id === 'lower-sofa')!
const rug = ORIGINAL.items.find(item => item.id === 'lower-rug')!
const round = ORIGINAL.items.find(item => item.id === 'upper-green-room-rug')!

describe('aligned apartment plan', () => {
  it('converts only the upper drawing offset and retains vertical coordinates', () => {
    expect(fromAuthoredX(594, 'upper')).toBe(fromAuthoredX(83, 'lower'))
    for (const width of [250, 420, 700]) {
      const source = { x: 84, y: 40, z: 987.2 }
      const rounded = fromWorld(toWorld(source, width), width)
      expect(rounded.x).toBeCloseTo(source.x)
      expect(rounded.z).toBeCloseTo(source.z)
      expect(rounded).toHaveProperty('y', 40)
      expect(fromCm(toCm(99, width), width)).toBeCloseTo(99)
    }
    expect(toCm(99)).toBe(105)
    expect(toCm(99, 440)).toBe(110)
    expect(rotationY(90)).toBe(-Math.PI / 2)
  })

  it('validates every Original footprint without moving it', () => {
    expect(ORIGINAL.items.map(item => [item.id, placementError(item)]).filter(([, error]) => error)).toEqual([])
  })

  it('catches outside edges and a rotated piece crossing a stair void with every corner on the slab', () => {
    expect(onSlab({ ...sofa, x: 82 })).toBe(false)
    const piece = { ...sofa, floor: 'upper' as const, x: 152, z: 927, width: 320, depth: 12, yawDeg: 90 }
    expect(onSlab(piece)).toBe(false)
    expect(onSlab({ ...piece, x: 167 })).toBe(true)
  })

  it('supports rug overlap and round footprints with equal axes', () => {
    expect(onSlab({ ...rug, x: sofa.x - 65, z: sofa.z })).toBe(true)
    expect(placementError({ ...round, width: round.width + 1 })).toMatch(/equal/)
  })

  it('finds an available spot near the edge without stacking the duplicate', () => {
    const item = { ...round, x: 132, z: 177 }
    const placed = nearbyPlacement({ ...item, id: 'copy', x: 102, z: 150 }, [item], 420)
    expect(placed).toBeDefined()
    expect(placementError(placed!)).toBeNull()
    expect([placed!.x, placed!.z]).not.toEqual([item.x, item.z])
  })
})
