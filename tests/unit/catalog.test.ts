import { describe, expect, it } from 'vitest'
import { Box3, Vector3 } from 'three'
import { measuredPieces } from '../../src/model/catalog'
import { addItem } from '../../src/model/commands'
import { ORIGINAL } from '../../src/model/original'
import { onSlab } from '../../src/model/placement'
import { toCm } from '../../src/model/plan'
import { pieceTemplate, type PieceId } from '../../src/scene/pieces'
import { decodeExport, encodeExport } from '../../src/storage/codec'

describe('measured catalog furniture', () => {
  for (const id of Object.keys(measuredPieces) as PieceId[]) {
    it(id + ' rests on the floor and matches its centered footprint', () => {
      expect(ORIGINAL.items.some(item => item.catalogId === id)).toBe(false)
      const { width, height, depth } = measuredPieces[id]
      const bounds = new Box3().setFromObject(pieceTemplate(id).origin, true)
      const center = bounds.getCenter(new Vector3())
      const size = bounds.getSize(new Vector3())
      expect(bounds.min.y).toBeCloseTo(0)
      expect(center.x).toBeCloseTo(0)
      expect(center.z).toBeCloseTo(0)
      expect(size.x).toBeCloseTo(width)
      expect(size.y).toBeCloseTo(height)
      expect(size.z).toBeCloseTo(depth)
    })
  }

  it('keeps the Singapore sofa feet at 50 mm diameter and 35 mm high after fitting', () => {
    const { origin } = pieceTemplate('singapore-sofa')
    origin.updateMatrixWorld(true)
    const feet = origin.getObjectsByProperty('name', 'Foot')
    expect(feet).toHaveLength(8)
    for (const foot of feet) {
      const bounds = new Box3().setFromObject(foot, true)
      const size = bounds.getSize(new Vector3())
      expect(bounds.min.y).toBeCloseTo(0)
      expect(toCm(size.x)).toBeCloseTo(5)
      expect(toCm(size.z)).toBeCloseTo(5)
      expect(toCm(size.y)).toBeCloseTo(3.5)
    }
  })

  it('fits the Amit crib and mattress to their separate measurements', () => {
    const { origin } = pieceTemplate('amit-crib')
    const crib = new Box3().setFromObject(origin, true).getSize(new Vector3())
    expect(toCm(crib.x)).toBeCloseTo(72)
    expect(toCm(crib.z)).toBeCloseTo(132)
    expect(toCm(crib.y)).toBeCloseTo(110)
    const mattress = new Box3().setFromObject(origin.getObjectByName('Mattress')!, true).getSize(new Vector3())
    expect(toCm(mattress.x)).toBeCloseTo(66.5)
    expect(toCm(mattress.z)).toBeCloseTo(127)
  })

  it('keeps 69 cm free below the front rail of the Arkelstorp desk', () => {
    const { origin } = pieceTemplate('arkelstorp-desk')
    origin.updateMatrixWorld(true)
    const rail = new Box3().setFromObject(origin.getObjectByName('Front rail')!, true)
    expect(toCm(rail.min.y)).toBeCloseTo(69)
  })

  it('keeps the seat 27 cm above the floor after fitting the chair', () => {
    const { origin } = pieceTemplate('kids-chair')
    origin.updateMatrixWorld(true)
    const bounds = new Box3().setFromObject(origin.getObjectByName('Seat')!, true)
    expect(toCm(bounds.max.y)).toBeCloseTo(27)
  })

  it('places the whole set clear of the stair opening and saves three independent items', () => {
    const width = 460
    const items = addItem([], 'kids-table-set', 'upper', { x: 190, z: 900 }, width, 'set')
    const [table, left, right] = items
    expect(items.map(piece => piece.catalogId)).toEqual(['kids-table', 'kids-chair', 'kids-chair'])
    expect(items.every(onSlab)).toBe(true)
    expect(table.x).toBeGreaterThan(190)
    expect(items.map(piece => [toCm(piece.width, width), toCm(piece.depth, width), toCm(piece.height)].map(Math.round)))
      .toEqual([[60, 60, 50], [29, 29, 52], [29, 29, 52]])
    expect(toCm(table.x - left.x, width)).toBeCloseTo(34)
    expect(toCm(right.x - table.x, width)).toBeCloseTo(34)
    expect([left.z, right.z]).toEqual([table.z, table.z])
    expect([left.yawDeg, right.yawDeg]).toEqual([90, 270])
    const design = { ...ORIGINAL, id: 'playroom', name: 'Playroom', items }
    expect(decodeExport(encodeExport(design, width)).design).toEqual(design)
  })

  it('inserts measured dimensions on a recalibrated plan and round-trips both floors', () => {
    const lower = addItem([], 'sage-lounge-chair', 'lower', { x: 270, z: 500 }, 500, 'chair')
    const items = addItem(lower, 'fluted-sideboard', 'upper', { x: 270, z: 500 }, 500, 'storage')
    expect(items.map(item => [toCm(item.width, 500), toCm(item.depth, 500), toCm(item.height)].map(Math.round)))
      .toEqual([[74, 77, 83], [160, 46, 72]])
    const design = { ...ORIGINAL, id: 'custom', name: 'Custom', items }
    expect(decodeExport(encodeExport(design, 500)).design).toEqual(design)
  })
})
