import type { CatalogId } from './catalog'
import type { Floor, Point } from './plan'

export const ORIGINAL_ID = 'original'

export type Item = Readonly<Point & {
  id: string
  catalogId: CatalogId
  floor: Floor
  yawDeg: number
  width: number
  depth: number
  height: number
  color: string
}>

export type Design = Readonly<{
  id: string
  name: string
  updatedAt: string
  items: readonly Item[]
}>

export type Library = Readonly<{
  version: 1
  activeId: string
  widthCm: number
  designs: readonly Design[]
}>

export type DesignExport = Readonly<{
  version: 1
  apartment: 'hoofien-3-tlv'
  widthCm: number
  design: Design
}>
