import { catalog, type CatalogId } from './catalog'
import { fromAuthoredX, normalizeAngle, type Floor } from './plan'
import { ORIGINAL_ID, type Design, type Item } from './types'

function original(floor: Floor, key: string, catalogId: CatalogId, x: number, z: number, yawDeg = 0): Item {
  const { width, depth, height, color } = catalog[catalogId]
  return Object.freeze({
    id: floor + '-' + key, catalogId, floor, x: fromAuthoredX(x, floor), z,
    yawDeg: normalizeAngle(yawDeg), width, depth, height, color,
  })
}

const items = Object.freeze([
  original('lower', 'kitchen-runner', 'kitchen-runner', 401, 1113.5),
  original('lower', 'dining-table', 'dining-table', 332, 814),
  ...Array.from({ length: 4 }, (_, index) => {
    const a = .56 + index * Math.PI / 2
    return original('lower', 'dining-chair-' + (index + 1), 'dining-chair', 332 + 67 * Math.sin(a), 814 + 67 * Math.cos(a), -a * 180 / Math.PI)
  }),
  original('lower', 'counter-stool-1', 'counter-stool', 307, 954, 180),
  original('lower', 'counter-stool-2', 'counter-stool', 356, 954, 180),
  original('lower', 'hutch', 'glass-hutch', 456.5, 838, 90),
  original('lower', 'bench', 'living-bench', 461.5, 735.5, 270),
  original('lower', 'lamp', 'floor-lamp', 451, 663),
  original('lower', 'media-console', 'media-console', 103.5, 500, 90),
  original('lower', 'plant-1', 'linen-plant', 108, 359),
  original('lower', 'plant-2', 'terracotta-plant', 108, 637),
  original('lower', 'plant-3', 'large-plant', 440, 319),
  original('lower', 'rug', 'patterned-rug', 296, 507),
  original('lower', 'sofa', 'linen-sofa', 427.5, 505, 270),
  original('lower', 'armchair-1', 'rust-armchair', 309, 335, -2.88 * 180 / Math.PI),
  original('lower', 'armchair-2', 'rust-armchair', 309, 657, -.36 * 180 / Math.PI),
  original('lower', 'coffee-table', 'coffee-table', 298.5, 500, 90),
  original('lower', 'piano', 'digital-piano', 108.5, 967, 90),
  original('lower', 'office-desk', 'office-desk', 136, 155),
  original('lower', 'office-chair', 'rolling-chair', 137, 211),
  original('lower', 'outdoor-bench-1', 'outdoor-bench', 224, 193, 90),
  original('lower', 'outdoor-bench-2', 'outdoor-bench', 404, 193, 270),
  original('lower', 'outdoor-table', 'outdoor-table', 314, 193, 90),
  original('lower', 'plant-stand', 'plant-stand', 464, 194, 90),
  original('upper', 'bedside-table-1', 'tall-bedside-table', 903, 649),
  original('upper', 'bedside-table-2', 'short-bedside-table', 883, 657),
  original('upper', 'primary-bed', 'primary-bed', 861, 551.5, 270),
  original('upper', 'bath-mat', 'bath-mat', 660.5, 1225.5),
  original('upper', 'hall-plant', 'hall-plant', 612, 1113),
  original('upper', 'hall-storage-1', 'hall-glass-storage', 617, 522, 270),
  original('upper', 'hall-storage-2', 'hall-open-storage', 616, 591, 270),
  original('upper', 'hall-storage-3', 'hall-planted-storage', 617, 660, 270),
  original('upper', 'hall-storage-4', 'hall-low-storage', 728, 712, 0),
  original('upper', 'hall-desk', 'hall-desk', 617, 745, 90),
  original('upper', 'hall-chair', 'hall-chair', 661, 741, 270),
  original('upper', 'green-room-bed', 'green-room-bed', 747.5, 195.5, 270),
  original('upper', 'green-room-table', 'oak-bedside-table', 812, 280),
  original('upper', 'green-room-rug', 'round-rug', 734, 336),
  original('upper', 'green-room-cabinet', 'green-room-cabinet', 613, 215.5, 90),
  original('upper', 'pink-room-bed', 'pink-storage-bed', 943, 1252),
  original('upper', 'pink-room-bench', 'pink-foot-bench', 956.5, 1139.5),
  original('upper', 'pink-room-pouf', 'knitted-pouf', 867, 1296),
  original('upper', 'pink-room-dressing-table', 'dressing-table', 786, 1242, 90),
])

export const ORIGINAL: Design = Object.freeze({
  id: ORIGINAL_ID, name: 'Original', updatedAt: '2026-01-01T00:00:00.000Z', items,
})
