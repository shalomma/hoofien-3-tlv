import { describe, expect, it } from 'vitest'
import { Box3, Vector3 } from 'three'
import { measuredPieces } from '../../src/model/catalog'
import { addItem } from '../../src/model/commands'
import { ORIGINAL } from '../../src/model/original'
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

  it('inserts measured dimensions on a recalibrated plan and round-trips both floors', () => {
    const lower = addItem([], 'sage-lounge-chair', 'lower', { x: 270, z: 500 }, 500, 'chair')
    const items = addItem(lower, 'fluted-sideboard', 'upper', { x: 270, z: 500 }, 500, 'storage')
    expect(items.map(item => [toCm(item.width, 500), toCm(item.depth, 500), toCm(item.height)].map(Math.round)))
      .toEqual([[74, 77, 83], [160, 46, 72]])
    const design = { ...ORIGINAL, id: 'custom', name: 'Custom', items }
    expect(decodeExport(encodeExport(design, 500)).design).toEqual(design)
  })
})
