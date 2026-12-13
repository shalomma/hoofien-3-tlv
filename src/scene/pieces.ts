import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { measuredPieces } from '../model/catalog'

export type PieceId = keyof typeof measuredPieces

// Author in local centimetres, Y up, front facing -Z. The first material
// is the finish the user can change independently on each instance.
type Builder = (finish: T.MeshStandardMaterial) => T.Group

function material(color: string) {
  return new T.MeshStandardMaterial({ color, roughness: .82 })
}

function box(width: number, height: number, depth: number, radius: number) {
  return new RoundedBoxGeometry(width, height, depth, 2, radius)
}

function part(group: T.Group, geometry: T.BufferGeometry, finish: T.Material, x: number, y: number, z: number) {
  const mesh = new T.Mesh(geometry, finish)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

const loungeChair: Builder = fabric => {
  const chair = new T.Group()
  const walnut = material('#814c30')
  const leg = box(4.5, 54, 5, 1.5)
  const arm = box(6, 4, 72, 1.9)
  const support = box(5, 6, 73, 1.2)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      part(chair, leg, walnut, side * 34, 26.9, end * 25).rotation.x = -end * .16
    }
    part(chair, arm, walnut, side * 34, 55, 0).rotation.x = -.045
    part(chair, support, walnut, side * 32, 26, 0).rotation.x = .1
  }
  part(chair, box(64, 5, 68, 1.5), walnut, 0, 26, 0).rotation.x = .1
  part(chair, box(64, 49, 4, 1.3), walnut, 0, 52, 34).rotation.x = .23
  part(chair, box(62, 15, 64, 6), fabric, 0, 36, -5).rotation.x = .1
  part(chair, box(62, 46, 16, 7), fabric, 0, 59, 23).rotation.x = .23
  return chair
}

const sideboard: Builder = wood => {
  const cabinet = new T.Group()
  const brass = material('#c99352')
  const door = box(38.8, 56, 3, 1)
  const slat = box(1.7, 55, 1.2, .5)
  const handle = new T.CylinderGeometry(1.1, 1.1, 2, 16)
  part(cabinet, box(136, 12, 32, 2), material('#814c30'), 0, 6, 0)
  part(cabinet, box(160, 60, 41, 2), wood, 0, 42, 1.5)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 39.3
    part(cabinet, door, wood, x, 42, -20)
    for (let j = -6; j <= 6; j++) part(cabinet, slat, wood, x + j * 2.92, 42, -21.7)
    part(cabinet, handle, brass, x + (i % 2 ? -15 : 15), 55, -23).rotation.x = Math.PI / 2
  }
  return cabinet
}

const builders: Record<PieceId, Builder> = {
  'sage-lounge-chair': loungeChair,
  'fluted-sideboard': sideboard,
}

export function pieceTemplate(id: PieceId) {
  const entry = measuredPieces[id]
  const piece = builders[id](material(entry.color))
  // Include the full silhouette, even angled legs and handles, in the footprint.
  const bounds = new T.Box3().setFromObject(piece, true)
  const size = bounds.getSize(new T.Vector3())
  const center = bounds.getCenter(new T.Vector3())
  piece.position.sub(center.setY(bounds.min.y))
  const fit = new T.Group().add(piece)
  fit.scale.set(entry.width / size.x, entry.height / size.y, entry.depth / size.z)
  const visual = new T.Group().add(fit)
  return { origin: new T.Group().add(visual), cutawayHeight: 1, shades: [] }
}
