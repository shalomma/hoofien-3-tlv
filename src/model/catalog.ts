import { fromCm, scaleFor } from './plan'

type Category = 'Seating' | 'Tables and desks' | 'Beds' | 'Storage' | 'Rugs' | 'Lighting' | 'Plants' | 'Other'
type Footprint = 'rectangle' | 'circle'
type Slot = 'Upholstery' | 'Wood' | 'Frame' | 'Top' | 'Base' | 'Pot' | 'Finish'
type Entry = {
  label: string
  category: Category
  width: number
  depth: number
  height: number
  color: string
  slot: Slot
  footprint: Footprint
  fabric?: string
  estimatedHeight?: boolean
}

function entry(label: string, category: Category, width: number, depth: number, height: number, color: string, slot: Slot, footprint: Footprint = 'rectangle'): Entry {
  return { label, category, width, depth, height, color, slot, footprint }
}

// Catalog-only pieces are measured in cm, independent of the reference plan.
function measured(label: string, category: Category, widthCm: number, depthCm: number, heightCm: number,
  color: string, slot: Slot, footprint: Footprint = 'rectangle') {
  return entry(label, category, fromCm(widthCm), fromCm(depthCm), fromCm(heightCm), color, slot, footprint)
}

export const measuredPieces = {
  'stokke-chair': measured('Stokke chair', 'Seating', 46, 49, 79, '#eed0af', 'Wood'),
  'singapore-sofa': {
    ...measured('Singapore sofa', 'Seating', 230, 90, 75, '#7a7a7d', 'Upholstery'),
    fabric: 'Corduroy 9921',
    estimatedHeight: true,
  },
  'kids-chair': measured('Kids’ wooden chair', 'Seating', 29, 29, 52, '#dcdad6', 'Finish'),
  'kids-table': measured('Kids’ wooden table', 'Tables and desks', 60, 60, 50, '#dcdad6', 'Top'),
  'kids-bed': {
    ...measured('Kids’ bed', 'Beds', 90, 190, 47, '#e6c287', 'Frame'),
    estimatedHeight: true,
  },
  'amit-crib': measured('Amit crib', 'Beds', 72, 132, 110, '#e5e6e4', 'Frame'),
  'sage-lounge-chair': measured('Sage lounge chair', 'Seating', 74, 77, 83, '#719489', 'Upholstery'),
  'fluted-sideboard': measured('Fluted sideboard', 'Storage', 160, 46, 72, '#c59059', 'Wood'),
  'arkelstorp-desk': measured('IKEA Arkelstorp desk', 'Tables and desks', 140, 70, 74, '#d6a062', 'Top'),
}

export const catalog = {
  ...measuredPieces,
  'linen-sofa': entry('Linen sofa', 'Seating', 266, 97, 81, '#ded2bf', 'Upholstery'),
  'rust-armchair': entry('Rust armchair', 'Seating', 64, 74, 80, '#b35439', 'Upholstery'),
  'coffee-table': entry('Coffee table', 'Tables and desks', 122, 47, 35, '#c18b54', 'Wood'),
  'patterned-rug': entry('Patterned rug', 'Rugs', 210, 290, 1.85, '#d5c9b5', 'Base'),
  'media-console': entry('Media console', 'Storage', 198, 37, 44, '#faf7ef', 'Finish'),
  'living-bench': entry('Living room bench', 'Seating', 89, 31, 43, '#d8b78e', 'Wood'),
  'floor-lamp': entry('Standing lamp', 'Lighting', 28, 28, 171, '#c18b54', 'Finish', 'circle'),
  'linen-plant': entry('Plant in linen pot', 'Plants', 28, 28, 70, '#e7e1d6', 'Pot', 'circle'),
  'terracotta-plant': entry('Plant in terracotta pot', 'Plants', 32, 32, 80, '#b8845e', 'Pot', 'circle'),
  'large-plant': entry('Large floor plant', 'Plants', 38, 38, 95, '#e7e1d6', 'Pot', 'circle'),
  'dining-table': entry('Dining table', 'Tables and desks', 114, 114, 74, '#c18b54', 'Wood', 'circle'),
  'dining-chair': entry('Dining chair', 'Seating', 40, 42, 74, '#303337', 'Upholstery'),
  'counter-stool': entry('Counter stool', 'Seating', 40, 42, 72, '#faf7ef', 'Upholstery'),
  'glass-hutch': entry('Glass-fronted hutch', 'Storage', 100, 41, 183, '#98b6ba', 'Frame'),
  'kitchen-runner': entry('Kitchen runner', 'Rugs', 146, 77, 1.2, '#a5a6a3', 'Base'),
  'digital-piano': entry('Digital piano', 'Other', 150, 45, 80, '#303337', 'Finish'),
  'office-desk': entry('Office desk', 'Tables and desks', 98, 46, 72, '#d8b78e', 'Top'),
  'rolling-chair': entry('Rolling chair', 'Seating', 46, 53, 90, '#bdb8b1', 'Upholstery'),
  'outdoor-bench': entry('Outdoor bench', 'Seating', 109, 50, 75, '#819dae', 'Upholstery'),
  'outdoor-table': entry('Outdoor table', 'Tables and desks', 84, 50, 38, '#996a46', 'Wood'),
  'plant-stand': entry('Plant stand', 'Plants', 100, 28, 101, '#faf7ef', 'Frame'),
  'primary-bed': entry('Primary bed', 'Beds', 155, 182, 51, '#e7e1d6', 'Frame'),
  'tall-bedside-table': entry('Tall bedside table', 'Tables and desks', 34, 34, 45, '#f6f5f1', 'Top', 'circle'),
  'short-bedside-table': entry('Short bedside table', 'Tables and desks', 34, 34, 37, '#f6f5f1', 'Top', 'circle'),
  'hall-plant': entry('Hall floor plant', 'Plants', 26, 26, 65, '#e7e1d6', 'Pot', 'circle'),
  'bath-mat': entry('Bath mat', 'Rugs', 55, 79, 1.35, '#71979a', 'Base'),
  'hall-desk': entry('Hall desk', 'Tables and desks', 94, 46, 72, '#e2c4a0', 'Top'),
  'hall-chair': entry('Hall chair', 'Seating', 42, 44, 81, '#bdb8b1', 'Upholstery'),
  'hall-glass-storage': entry('Hall glass storage', 'Storage', 70, 42, 191, '#f6f5f1', 'Frame'),
  'hall-planted-storage': entry('Hall storage with plant', 'Storage', 70, 42, 191, '#f6f5f1', 'Frame'),
  'hall-open-storage': entry('Open hall storage', 'Storage', 70, 40, 191, '#f6f5f1', 'Frame'),
  'hall-low-storage': entry('Low hall storage', 'Storage', 43, 42, 116, '#f6f5f1', 'Frame'),
  'green-room-bed': entry('Green room double bed', 'Beds', 127, 177, 77, '#506875', 'Frame'),
  'oak-bedside-table': entry('Oak bedside table', 'Tables and desks', 26, 26, 27, '#d8b78e', 'Wood', 'circle'),
  'round-rug': entry('Round rug', 'Rugs', 98, 98, 1.5, '#c9b4a0', 'Base', 'circle'),
  'green-room-cabinet': entry('Green room low cabinet', 'Storage', 131, 36, 54, '#f6f5f1', 'Finish'),
  'pink-storage-bed': entry('Pink room storage bed', 'Beds', 92, 184, 75, '#c8d3d0', 'Frame'),
  'pink-foot-bench': entry('Pink room foot bench', 'Seating', 61, 39, 47, '#d5c3b9', 'Upholstery'),
  'knitted-pouf': entry('Knitted pouf', 'Seating', 42, 42, 35, '#e7e1d6', 'Upholstery', 'circle'),
  'dressing-table': entry('Dressing table', 'Tables and desks', 118, 42, 75, '#f6f5f1', 'Finish'),
} satisfies Record<string, Entry>

export type CatalogId = keyof typeof catalog

// The set is a catalog shortcut. Designs store three ordinary, editable items.
export const kidsSet = {
  id: 'kids-table-set',
  label: 'Kids’ table & 2 chairs',
  seatHeightCm: 27,
  members: [
    { catalogId: 'kids-table', xCm: 0, yawDeg: 0 },
    { catalogId: 'kids-chair', xCm: -34, yawDeg: 90 },
    { catalogId: 'kids-chair', xCm: 34, yawDeg: 270 },
  ],
} as const
export type CatalogChoice = CatalogId | typeof kidsSet.id

export function catalogMembers(choice: CatalogChoice) {
  return choice === kidsSet.id ? kidsSet.members : [{ catalogId: choice, xCm: 0, yawDeg: 0 }]
}

export const variants = Object.keys(catalog) as CatalogId[]

// Insert measured models at their real size even on a recalibrated floor.
// Existing pieces (including models already placed) stay anchored to the plan.
export function defaultSize(id: CatalogId, widthCm: number) {
  const { width, depth, height } = catalog[id]
  const scale = Object.hasOwn(measuredPieces, id) ? scaleFor(widthCm) : 1
  return { width: width / scale, depth: depth / scale, height }
}
