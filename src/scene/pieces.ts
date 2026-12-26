import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { kidsSet, measuredPieces } from '../model/catalog'
import { toCm } from '../model/plan'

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

function birch(wood = material('#e1c9b3')) {
  const width = 96, height = 256
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const grain = x + 2 * Math.sin(y * .025 + x * .09) + .7 * Math.sin(y * .062 + x)
      const shade = 245 + 6 * Math.sin(grain * .7) - 18 * Math.pow(Math.cos(grain * 1.4), 12)
      data.set([shade, shade, shade, 255], (y * width + x) * 4)
    }
  }
  const texture = new T.DataTexture(data, width, height)
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipMapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  wood.map = texture
  return wood
}

// Rounded plywood with a thin painted face and a visible edge below it.
function panel(width: number, depth: number, thickness: number, radius: number, finish: T.Material) {
  const board = new T.Group()
  const x = width / 2, z = depth / 2, r = radius
  const outline = new T.Shape()
  outline.moveTo(-x + r, -z)
  outline.lineTo(x - r, -z)
  outline.quadraticCurveTo(x, -z, x, -z + r)
  outline.lineTo(x, z - r)
  outline.quadraticCurveTo(x, z, x - r, z)
  outline.lineTo(-x + r, z)
  outline.quadraticCurveTo(-x, z, -x, z - r)
  outline.lineTo(-x, -z + r)
  outline.quadraticCurveTo(-x, -z, -x + r, -z)
  function layer(base: number, height: number, surface: T.Material) {
    const geometry = new T.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false, curveSegments: 8 })
    geometry.rotateX(-Math.PI / 2)
    part(board, geometry, surface, 0, base, 0)
  }
  layer(-thickness, thickness - .2, material('#cbb098'))
  layer(-.2, .2, finish)
  return board
}

const kidsTable: Builder = finish => {
  const table = new T.Group()
  const wood = birch()
  const leg = box(6, 48.4, 6, .65)
  for (const x of [-22, 22]) for (const z of [-22, 22]) {
    part(table, leg, wood, x, 24.2, z)
  }
  const top = panel(60, 60, 1.6, 4.8, finish)
  top.position.y = 50
  table.add(top)
  return table
}

const kidsChair: Builder = finish => {
  const chair = new T.Group()
  const wood = birch()
  const legHeight = kidsSet.seatHeightCm - 1.2
  const front = box(3.8, legHeight, 3.8, .45)
  const back = box(3.8, 52, 3.8, .45)
  const rail = new T.CylinderGeometry(1, 1, 24, 16)
  for (const x of [-12, 12]) {
    part(chair, front, wood, x, legHeight / 2, -11.5)
    part(chair, back, wood, x, 26, 12.6)
    part(chair, rail, wood, x, 19.5, .55).rotation.x = Math.PI / 2
  }
  for (const z of [-11.5, 12.6]) part(chair, rail, wood, 0, 20, z).rotation.z = Math.PI / 2
  part(chair, rail, wood, 0, 33, 12.6).rotation.z = Math.PI / 2
  const seat = panel(29, 25.2, 1.2, 1.8, finish)
  seat.position.set(0, kidsSet.seatHeightCm, -1.9)
  seat.name = 'Seat'
  const rest = panel(28.5, 12, 1.2, 1.8, finish)
  rest.rotation.x = -Math.PI / 2 + .09
  rest.position.set(0, 45.8, 10.1)
  chair.add(seat, rest)
  return chair
}

const amitCrib: Builder = frame => {
  const crib = new T.Group()
  // The reference lists the mattress width as 66/7 cm. Use the midpoint.
  const mattress = part(crib, box(66.5, 10, 127, 1.8), material('#fdfdfc'), 0, 40, 0)
  mattress.name = 'Mattress'
  part(crib, box(66.5, 2, 127, .25), frame, 0, 34, 0)

  // Softly arched crowns on the two short ends.
  const profile = new T.Shape()
  profile.moveTo(-35.5, 102.5)
  profile.lineTo(-35.5, 104)
  profile.quadraticCurveTo(-35.5, 106, -33, 106.5)
  profile.quadraticCurveTo(0, 112.5, 33, 106.5)
  profile.quadraticCurveTo(35.5, 106, 35.5, 104)
  profile.lineTo(35.5, 102.5)
  profile.closePath()
  const crown = new T.ExtrudeGeometry(profile, {
    depth: 1.5, bevelSize: .5, bevelThickness: .5, bevelSegments: 4, curveSegments: 16,
  }).translate(0, 0, -.75)
  const post = box(4.4, 95.25, 2.4, .35)
  const fastener = new T.CylinderGeometry(.72, .72, .1, 16).rotateX(Math.PI / 2)
  const steel = material('#aaaead')
  const endRail = box(63.2, 8, 2.5, .2)
  const endSlat = new RoundedBoxGeometry(3.6, 67, 1.7, 1, .15)
  const sideRail = box(2.75, 4, 127, .22)
  const sideSlat = new RoundedBoxGeometry(1.8, 56, 3.5, 1, .16)

  const rubber = material('#898c8b')
  const enamel = material('#e1e2e0')
  const stem = new T.CylinderGeometry(.75, .75, 3.2, 12)
  const fork = box(1.4, 3, 3.5, .5)
  const wheel = new T.CylinderGeometry(2.45, 2.45, 1.1, 24).rotateZ(Math.PI / 2)
  const hub = new T.CylinderGeometry(2.1, 2.1, .35, 24).rotateZ(Math.PI / 2)
  for (const sign of [-1, 1]) {
    const z = sign * 64.75
    part(crib, crown, frame, 0, 0, z)
    part(crib, endRail, frame, 0, 31, z)
    for (let i = 0; i < 8; i++) part(crib, endSlat, frame, (i - 3.5) * 7.4, 68.5, z)
    for (const x of [-33.8, 33.8]) {
      part(crib, post, frame, x, 54.625, z)
      for (const y of [33, 93]) part(crib, fastener, steel, x, y, sign * 65.95)
      // Twin casters sit just inboard of the posts.
      const axle = sign * 63.55
      part(crib, stem, enamel, x, 5.6, z)
      part(crib, fork, enamel, x, 3.65, sign * 64)
      for (const side of [-1, 1]) {
        part(crib, wheel, rubber, x + side * 1.2, 2.45, axle)
        part(crib, hub, enamel, x + side * 1.9, 2.45, axle)
      }
    }
    const x = sign * 34.625
    for (const y of [33, 93]) part(crib, sideRail, frame, x, y, 0)
    for (let i = -6; i <= 6; i++) part(crib, sideSlat, frame, x, 63, i * 9.35)
  }
  return crib
}

// Weld the faces before shaping them so the highlights roll over the edges.
function paddedBox(width: number, height: number, depth: number, kind: 'seat' | 'arm' | 'back' | 'pillow') {
  const pillow = kind === 'pillow'
  const cube = new T.BoxGeometry(2, 2, 2, 24, pillow ? 24 : 16, pillow ? 2 : 16)
  cube.deleteAttribute('normal')
  cube.deleteAttribute('uv')
  const geometry = mergeVertices(cube)
  const position = geometry.attributes.position
  for (let i = 0; i < position.count; i++) {
    let x = position.getX(i), y = position.getY(i), z = position.getZ(i)
    if (pillow) {
      // Pinched edges, raised corners and small gathers along the seams.
      const loft = Math.sqrt(Math.max(0, (1 - x * x) * (1 - y * y)))
      const folds = Math.sin(x * 21 + y) * y ** 6 + Math.sin(y * 25 - x) * x ** 6
      z *= .05 + loft * (.95 + .16 * folds)
      x *= .95 + .05 * y * y
      y *= .95 + .05 * x * x
    } else {
      const round = (x ** 12 + y ** 12 + z ** 12) ** (-1 / 12)
      x *= round
      y *= round
      z *= round
      if (kind === 'seat') {
        y += .28 * Math.max(0, y) * (1 - x * x) * (1 - .5 * z * z)
        z *= 1 + .025 * (1 - x * x) * (1 - y * y)
      }
    }
    x *= width / 2
    y *= height / 2
    z *= depth / 2
    position.setXYZ(i, x, y, z)
  }
  geometry.computeVertexNormals()
  if (pillow) return geometry

  // Keep the ribs vertical on the front and running front to back on the
  // seat. Split UVs at the panel seams after smoothing the normals.
  const panels = geometry.toNonIndexed()
  const vertices = panels.attributes.position
  const uv = new T.BufferAttribute(new Float32Array(vertices.count * 2), 2)
  for (const { start, count, materialIndex } of panels.groups) {
    const side = materialIndex === 0 || materialIndex === 1
    const horizontal = materialIndex === 2 || materialIndex === 3
    for (let i = start; i < start + count; i++) {
      const u = side ? vertices.getZ(i) : vertices.getX(i)
      const v = horizontal ? vertices.getZ(i) : vertices.getY(i)
      uv.setXY(i, u / 9, v / 9)
    }
  }
  panels.setAttribute('uv', uv)
  return panels
}

function corduroy() {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const rib = Math.cos(x * Math.PI / 16) ** 6
      const nap = Math.sin(23 * x + 17 * y + x * y)
      const shade = 242 - 104 * rib + 12 * nap
      data.set([shade, shade, shade, 255], (y * size + x) * 4)
    }
  }
  const texture = new T.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.anisotropy = 8
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

// 50 mm diameter, 35 mm high, with a 5 mm center bore. The ribbed
// face sits against the sofa and the rounded rim faces the floor.
function sofaFoot(height: number) {
  const profile = [
    [.25, 0], [2.15, 0], [2.34, .05], [2.46, .18], [2.5, .36],
    [2.5, height], [2.32, height], [2.32, .25], [.5, .25],
    [.5, height], [.25, height], [.25, 0],
  ].map(([radius, y]) => new T.Vector2(radius, y))
  const shell = new T.LatheGeometry(profile, 32)
  const rib = new T.BoxGeometry(.12, height - .25, 1.82).translate(0, (height + .25) / 2, 1.41)
  const ribs = Array.from({ length: 6 }, (_, i) => rib.clone().rotateY(i * Math.PI / 3))
  return mergeGeometries([shell, ...ribs])
}

const singaporeSofa: Builder = fabric => {
  const sofa = new T.Group()
  fabric.map = corduroy()
  fabric.bumpMap = fabric.map
  fabric.bumpScale = .16
  fabric.roughness = .95
  const brass = material('#d89f4c')
  brass.roughness = .32
  brass.metalness = .36
  const black = material('#202023')
  const footHeight = 3.5
  const foot = sofaFoot(footHeight)
  const body = new T.Group()
  part(body, box(222, 3, 84, .35), brass, 0, 1.5, 0)
  const seat = paddedBox(91, 29, 66.4, 'seat')
  const arm = paddedBox(24, 59, 90, 'arm')
  const back = paddedBox(91, 60, 23, 'back')
  for (const side of [-1, 1]) {
    for (const x of [6.5, 104]) for (const z of [-39, 39]) {
      part(sofa, foot, black, side * x, 0, z).name = 'Foot'
    }
    part(body, seat, fabric, side * 45.5, 17.5, -11)
    part(body, arm, fabric, side * 103, 32.5, 0)
    part(body, back, fabric, side * 45.5, 33, 33.5)
  }

  const pillow = paddedBox(37, 38, 17, 'pillow')
  const pearl = material('#c4bdb6')
  const coral = material('#c26b5d')
  for (const side of [-1, 1]) {
    part(body, pillow, pearl, side * 72, 49.5, 11).rotation.set(.28, -side * .24, -side * .13)
  }
  part(body, pillow, coral, -42, 50.1, 2).rotation.set(.32, -.08, .18)
  // Fit the estimated height above the measured feet, preserving their size.
  const bodyHeight = new T.Box3().setFromObject(body, true).max.y
  body.scale.y = (toCm(measuredPieces['singapore-sofa'].height) - footHeight) / bodyHeight
  body.position.y = footHeight
  sofa.add(body)
  return sofa
}

const stokkeChair: Builder = finish => {
  const chair = new T.Group()
  const wood = birch(finish)
  const hardware = material('#2b2621')
  const rake = .49
  const railZ = (y: number) => -21.25 + rake * y
  // The photo shows two boards set four slots apart. Their heights are estimates.
  const slot = (i: number) => 13 + 3.6 * i
  const profile = new T.Shape()
  profile.moveTo(-1.63, .12)
  for (let i = 0; i <= 12; i++) {
    profile.lineTo(-1.63, slot(i) - .9)
    profile.lineTo(-.86, slot(i) - .9)
    profile.lineTo(-.86, slot(i) + .9)
    profile.lineTo(-1.63, slot(i) + .9)
  }
  profile.lineTo(-1.63, 78.88)
  profile.lineTo(1.63, 78.88)
  profile.lineTo(1.63, .12)
  profile.closePath()
  const upright = new T.ExtrudeGeometry(profile, {
    depth: 6.26, bevelThickness: .12, bevelSize: .12, bevelSegments: 2,
  }).translate(0, 0, -3.13)
  // Shear the rails so the grooves, feet and top edges stay level.
  function lean(geometry: T.BufferGeometry, foot = false) {
    const { position, uv } = geometry.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i)
      uv.setXY(i, .5 + (x + z) / 11, y / 79)
      // At the rear of each floor runner the cut slopes the other way.
      const slope = foot && z > 0 ? -rake : rake
      position.setZ(i, z + slope * (foot ? y + 2.75 : y))
    }
    geometry.computeVertexNormals()
  }
  lean(upright)
  const foot = box(3.5, 5.5, 42.5, .22)
  lean(foot, true)
  const screw = new T.CylinderGeometry(.46, .46, .1, 12).rotateZ(Math.PI / 2)
  for (const side of [-1, 1]) {
    const x = side * 21.25
    part(chair, upright, wood, x, 0, railZ(0)).scale.x = side
    part(chair, foot, wood, x, 2.75, 3.25)
    for (const y of [9, slot(8), 65, 75]) {
      part(chair, screw, hardware, side * 22.96, y, railZ(y))
    }
    part(chair, screw, hardware, side * 22.96, 2.75, 1)
  }
  const brace = new T.CylinderGeometry(.57, .57, 39.4, 16).rotateZ(Math.PI / 2)
  part(chair, brace, hardware, 0, 9, railZ(9))
  part(chair, box(39.4, 5.3, 3, .18), wood, 0, 2.75, 1)

  // Bow the two back boards toward the rear, following the sloping posts.
  const back = new T.BoxGeometry(39.4, 6, 1.6, 24, 1, 1)
  const points = back.attributes.position
  for (let i = 0; i < points.count; i++) {
    const bow = 2.8 * (1 - (points.getX(i) / 19.7) ** 2)
    points.setZ(i, points.getZ(i) + bow + rake * points.getY(i))
  }
  back.computeVertexNormals()
  for (const y of [65, 75]) part(chair, back, wood, 0, y, railZ(y))
  part(chair, box(40.6, 1.4, 23.5, .55), wood, 0, slot(12), 8.2).name = 'Seat'
  part(chair, box(40.6, 1.4, 29, .55), wood, 0, slot(8), 3.25).name = 'Footrest'
  return chair
}

function bedEnd(height: number, handle = false) {
  const panel = new T.Shape()
  panel.moveTo(-44.8, .2)
  panel.lineTo(-44.8, height - 8)
  panel.quadraticCurveTo(-44.8, height - .2, -37, height - .2)
  panel.lineTo(37, height - .2)
  panel.quadraticCurveTo(44.8, height - .2, 44.8, height - 8)
  panel.lineTo(44.8, .2)
  // The panel continues down to the floor on either side of the cutout.
  panel.lineTo(40, .2)
  panel.lineTo(40, 4)
  panel.quadraticCurveTo(40, 6.2, 37.8, 6.2)
  panel.lineTo(-37.8, 6.2)
  panel.quadraticCurveTo(-40, 6.2, -40, 4)
  panel.lineTo(-40, .2)
  panel.closePath()
  if (handle) {
    const slot = new T.Path()
    slot.absarc(10, height - 5, 1.8, -Math.PI / 2, Math.PI / 2)
    slot.absarc(-10, height - 5, 1.8, Math.PI / 2, 1.5 * Math.PI)
    slot.closePath()
    panel.holes.push(slot)
  }
  return new T.ExtrudeGeometry(panel, {
    depth: 1.6, bevelThickness: .2, bevelSize: .2, bevelSegments: 3, curveSegments: 12,
  }).translate(0, 0, -.8)
}

function dottedFabric(base: string, dot: string) {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  const colors = [base, dot].map(hex => new T.Color(hex).multiplyScalar(255))
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const distance = Math.hypot(x - (y < 64 ? 32 : 96), y % 64 - 32)
    const { r, g, b } = colors[distance < 5 ? 1 : 0]
    data.set([r, g, b, 255], (y * size + x) * 4)
  }
  const texture = new T.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return new T.MeshStandardMaterial({ map: texture, roughness: .95, side: T.DoubleSide })
}

function kidsDuvet() {
  // Wrap the fabric over the mattress edges while keeping the dot spacing
  // consistent across the top, shoulders and sides.
  const cloth = new T.PlaneGeometry(109, 146, 72, 104)
  const { position, uv } = cloth.attributes
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i), v = position.getY(i)
    const drop = Math.max(0, Math.abs(u) - 39)
    const angle = Math.min(Math.PI / 2, drop / 5.5)
    const z = -31.8 - Math.min(v, 61)
    const fold = Math.exp(-((z - 3 - .9 * Math.sin(u * .09)) ** 2) / 1.8)
    const x = Math.sign(u) * (Math.min(39, Math.abs(u)) + (5.5 - fold) * Math.sin(angle))
    const ripple = .25 * Math.sin(u * .33 + z * .21) + .22 * Math.cos(z * .49 - u * .08)
    const top = 34.4 + ripple - 1.4 * fold - 2.4 * Math.exp(-(v + 73) / 1.5)
    const y = 28.9 + (top - 28.9) * Math.cos(angle) - Math.max(0, drop - 5.5 * angle)
    // Tuck the end between the mattress and the slotted footboard.
    position.setXYZ(i, x, Math.max(22, y - Math.max(0, v - 61)), z)
    uv.setXY(i, u / 10, v / 14)
  }
  cloth.computeVertexNormals()
  return cloth
}

const kidsBed: Builder = finish => {
  const bed = new T.Group()
  const frame = birch(finish)
  const rail = box(2.2, 16, 186, .2)
  const head = bedEnd(47)
  const foot = bedEnd(34, true)
  for (const board of [rail, head, foot]) {
    const { position, uv } = board.attributes
    for (let i = 0; i < position.count; i++) {
      const along = board === rail ? position.getZ(i) / 186 : position.getX(i) / 90
      uv.setXY(i, (position.getY(i) + (board === rail ? 8 : 0)) / 47, along + .5)
    }
  }
  part(bed, head, frame, 0, 0, 94)
  part(bed, foot, frame, 0, 0, -94)
  for (const x of [-43.9, 43.9]) part(bed, rail, frame, x, 14, 0)
  part(bed, box(85.6, 13, 184, 2), material('#f8f7f5'), 0, 25.5, 0)
  part(bed, kidsDuvet(), dottedFabric('#b9a7b7', '#514354'), 0, 0, 0)

  const pillow = paddedBox(68, 45, 15, 'pillow')
  const { position } = pillow.attributes
  const uv = new T.BufferAttribute(new Float32Array(position.count * 2), 2)
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 8, position.getY(i) / 11)
  pillow.setAttribute('uv', uv)
  part(bed, pillow, dottedFabric('#cac8cd', '#ffffff'), 2, 36.8, 65).rotation.set(-Math.PI / 2 + .08, 0, -.07)
  return bed
}

// IKEA lists 140 x 70 x 74 cm with 69 cm free below the front rail.
// The remaining proportions are estimated from the product photos.
const arkelstorpDesk: Builder = finish => {
  const desk = new T.Group()
  const black = material('#29292b')
  const knobs = material('#a9a9a7')
  knobs.metalness = .5
  knobs.roughness = .4
  const top = box(140, 2.2, 70, .3)
  // Run the grain along the length of the top.
  const { position, uv } = top.attributes
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, .5 + (position.getZ(i) + position.getY(i)) / 74, .5 + position.getX(i) / 140)
  }
  part(desk, top, birch(finish), 0, 72.9, 0).name = 'Top'

  // The two inner faces of each leg taper toward the floor.
  const leg = box(5.5, 71.8, 5.5, .3)
  const points = leg.attributes.position
  for (let i = 0; i < points.count; i++) {
    const taper = 1 - .27 * (.5 - points.getY(i) / 71.8)
    points.setX(i, 2.75 - (2.75 - points.getX(i)) * taper)
    points.setZ(i, 2.75 - (2.75 - points.getZ(i)) * taper)
  }
  leg.computeVertexNormals()
  for (const [x, z, yaw] of [[1, 1, 0], [1, -1, 1], [-1, -1, 2], [-1, 1, 3]]) {
    part(desk, leg, black, x * 62.25, 35.9, z * 29.25).rotation.y = yaw * Math.PI / 2
  }
  const side = box(2, 21.8, 53, .2)
  for (const x of [-62.5, 62.5]) part(desk, side, black, x, 60.9, 0)
  part(desk, box(119, 21.8, 1.8, .2), black, 0, 60.9, 30)
  part(desk, box(119, 2.8, 2, .2), black, 0, 70.4, -30).name = 'Front rail'

  // Seen from the front (-Z), the drawers are on the left (+X).
  part(desk, box(38, 20.6, 59, .2), black, 40.4, 58.7, 0)
  const drawer = box(37.6, 10, 1.8, .25)
  const knob = new T.SphereGeometry(1.5, 20, 12)
  for (const y of [53.6, 64]) {
    part(desk, drawer, black, 40.4, y, -30.4).name = 'Drawer'
    part(desk, knob, knobs, 40.4, y, -32.4)
  }
  return desk
}

const builders: Record<PieceId, Builder> = {
  'arkelstorp-desk': arkelstorpDesk,
  'kids-bed': kidsBed,
  'stokke-chair': stokkeChair,
  'singapore-sofa': singaporeSofa,
  'amit-crib': amitCrib,
  'kids-chair': kidsChair,
  'kids-table': kidsTable,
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
