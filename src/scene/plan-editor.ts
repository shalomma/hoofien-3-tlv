import * as T from 'three'
import { catalog } from '../model/catalog'
import { FLOOR_END, PLAN_LEFT, PLAN_RIGHT, PLAN_TOP, rotationY, toWorld, type Floor, type Point } from '../model/plan'
import { onSlab } from '../model/placement'
import type { Item } from '../model/types'
import type { createFurniture } from './furniture'

type Context = { camera: T.OrthographicCamera; floor: Floor; level: T.Group }
export type EditorCallbacks = {
  select(item: Item | undefined, inspect: boolean): void
  move(item: Item): void
  notice(message: string): void
}

export function planCamera(aspect: number, width: number, height: number, floor: Floor, widthCm: number) {
  const start = toWorld({ x: PLAN_LEFT, z: PLAN_TOP }, widthCm)
  const end = toWorld({ x: PLAN_RIGHT, z: FLOOR_END[floor] }, widthCm)
  const padX = width / Math.max(width - 70, width * .59)
  const padY = height / Math.max(height - 62, height * .59)
  const span = Math.max((end.z - start.z) * padY, (end.x - start.x) * padX / aspect)
  const camera = new T.OrthographicCamera(-span * aspect / 2, span * aspect / 2, span / 2, -span / 2, 1, 3000)
  camera.position.set((start.x + end.x) / 2, 1400, (start.z + end.z) / 2)
  camera.up.set(0, 0, -1)
  camera.lookAt(camera.position.x, 0, camera.position.z)
  camera.updateMatrixWorld()
  return camera
}

export function createPlanInteraction(
  canvas: HTMLCanvasElement,
  furniture: ReturnType<typeof createFurniture>,
  context: () => Context | undefined,
  draw: () => void,
  callbacks: EditorCallbacks,
  signal: AbortSignal,
) {
  const raycaster = new T.Raycaster()
  const ground = new T.Plane(new T.Vector3(0, 1, 0), 0)
  const outlineGeometry = new T.BufferGeometry()
  const markerGeometry = new T.BufferGeometry()
  const points = new T.BufferAttribute(new Float32Array(49 * 3), 3)
  const markerPoints = new T.BufferAttribute(new Float32Array(3 * 3), 3)
  const distances = new T.BufferAttribute(new Float32Array(49), 1)
  outlineGeometry.setAttribute('lineDistance', distances)
  outlineGeometry.setAttribute('position', points)
  markerGeometry.setAttribute('position', markerPoints)
  const lineStyle = { depthTest: false, depthWrite: false, toneMapped: false }
  const solid = new T.LineBasicMaterial({ ...lineStyle, color: 0x135f48 })
  const invalid = new T.LineDashedMaterial({ ...lineStyle, color: 0xa13a1f, dashSize: 10, gapSize: 6 })
  const outline = new T.Line(outlineGeometry, solid)
  const marker = new T.Line(markerGeometry, solid)
  const selection = new T.Group()
  selection.add(outline, marker)
  outline.renderOrder = marker.renderOrder = 20
  outline.frustumCulled = marker.frustumCulled = false
  selection.visible = false
  let selected: Item | undefined
  let shownPreview: string | undefined
  const pointers = new Map<number, PointerEvent>()
  let multi = false
  let drag: { item: Item; press: Point; offset: Point; moving: boolean } | undefined

  function select(item: Item | undefined, usable = true) {
    selected = item
    const state = context()
    selection.visible = !!item && state?.floor === item.floor
    if (!item || !state || !selection.visible) return
    if (selection.parent !== state.level) state.level.add(selection)
    selection.position.set(item.x, 1, item.z)
    selection.rotation.y = rotationY(item.yawDeg)
    outline.material = usable ? solid : invalid
    const w = item.width / 2, d = item.depth / 2
    const circle = catalog[item.catalogId].footprint === 'circle'
    const corners = [[-w, -d], [w, -d], [w, d], [-w, d], [-w, -d]]
    const count = circle ? 49 : 5
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI / 24
      const [x, z] = circle ? [w * Math.cos(angle), d * Math.sin(angle)] : corners[i]
      points.setXYZ(i, x, 0, z)
      if (i > 0) distances.setX(i, distances.getX(i - 1) + Math.hypot(x - points.getX(i - 1), z - points.getZ(i - 1)))
    }
    points.needsUpdate = true
    outlineGeometry.setDrawRange(0, count)
    distances.needsUpdate = true
    const tip = Math.min(14, Math.max(5, w / 3))
    markerPoints.setXYZ(0, -tip, 0, -d + tip)
    markerPoints.setXYZ(1, 0, 0, -d - tip)
    markerPoints.setXYZ(2, tip, 0, -d + tip)
    markerPoints.needsUpdate = true
  }

  function rayAt(x: number, y: number, camera: T.OrthographicCamera) {
    const rect = canvas.getBoundingClientRect()
    camera.updateMatrixWorld()
    raycaster.setFromCamera(new T.Vector2(
      (x - rect.left) / rect.width * 2 - 1,
      -(y - rect.top) / rect.height * 2 + 1,
    ), camera)
    return raycaster.ray
  }

  function surfaceAt(event: PointerEvent, state: Context) {
    const position = rayAt(event.clientX, event.clientY, state.camera).intersectPlane(ground, new T.Vector3())
    return position ? state.level.worldToLocal(position) : undefined
  }

  function candidateAt(event: PointerEvent, state: Context) {
    const point = surfaceAt(event, state)
    if (!point || !drag) return
    const { item, offset } = drag
    return { ...item, x: point.x + offset.x, z: point.z + offset.z }
  }

  function cancelPreview() {
    if (shownPreview) {
      furniture.revert(shownPreview)
      select(drag?.item ?? selected)
      shownPreview = undefined
      callbacks.notice('')
      draw()
    }
    drag = undefined
  }

  function cancel() {
    const active = !!drag || pointers.size > 0
    cancelPreview()
    for (const id of pointers.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
    pointers.clear()
    multi = false
    return active
  }

  function pan(camera: T.OrthographicCamera, dx: number, dy: number) {
    const units = (camera.top - camera.bottom) / (camera.zoom * canvas.clientHeight)
    camera.position.x -= dx * units
    camera.position.z -= dy * units
  }

  function zoom(camera: T.OrthographicCamera, factor: number, x: number, y: number) {
    const before = rayAt(x, y, camera).intersectPlane(ground, new T.Vector3())
    camera.zoom = T.MathUtils.clamp(camera.zoom * factor, .45, 14)
    camera.updateProjectionMatrix()
    const after = rayAt(x, y, camera).intersectPlane(ground, new T.Vector3())
    if (before && after) camera.position.add(before.sub(after))
    draw()
  }

  function midpoint() {
    const rect = canvas.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  }

  canvas.addEventListener('pointerdown', event => {
    const state = context()
    if (!state || event.button !== 0) return
    pointers.set(event.pointerId, event)
    canvas.setPointerCapture(event.pointerId)
    if (pointers.size > 1 || multi) {
      multi = true
      cancelPreview()
      return
    }
    const point = surfaceAt(event, state)
    const item = furniture.pick(state.floor, raycaster.ray)
    callbacks.select(item, false)
    select(item)
    if (item && point) {
      drag = {
        item, press: { x: event.clientX, z: event.clientY },
        offset: { x: item.x - point.x, z: item.z - point.z }, moving: false,
      }
    }
    draw()
  }, { signal })

  canvas.addEventListener('pointermove', event => {
    const state = context(), previous = pointers.get(event.pointerId)
    if (!state || !previous) return
    pointers.set(event.pointerId, event)
    const dx = event.clientX - previous.clientX, dy = event.clientY - previous.clientY
    if (multi) {
      if (pointers.size !== 2) return
      const other = [...pointers.values()].find(pointer => pointer !== event)!
      const before = Math.hypot(previous.clientX - other.clientX, previous.clientY - other.clientY)
      const after = Math.hypot(event.clientX - other.clientX, event.clientY - other.clientY)
      pan(state.camera, dx / 2, dy / 2)
      zoom(state.camera, before && after ? after / before : 1,
        (event.clientX + other.clientX) / 2, (event.clientY + other.clientY) / 2)
      return
    }
    if (drag) {
      drag.moving ||= Math.hypot(event.clientX - drag.press.x, event.clientY - drag.press.z) >= 5
      if (!drag.moving) return
      const next = candidateAt(event, state)
      if (!next) return
      const valid = onSlab(next)
      furniture.preview(next)
      shownPreview = next.id
      select(next, valid)
      callbacks.notice(valid ? '' : 'Keep the item on the floor.')
    } else pan(state.camera, dx, dy)
    draw()
  }, { signal })

  canvas.addEventListener('pointerup', event => {
    const state = context()
    if (!state || !pointers.delete(event.pointerId)) return
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    if (multi) {
      if (!pointers.size) multi = false
      return
    }
    if (!drag) return
    const { item, moving } = drag
    const next = moving ? candidateAt(event, state) : undefined
    cancelPreview()
    if (next && onSlab(next)) callbacks.move(next)
    else if (next) callbacks.notice('Keep the item on the floor.')
    callbacks.select(item, true)
    draw()
  }, { signal })

  const lost = (event: PointerEvent) => {
    if (!pointers.delete(event.pointerId)) return
    cancelPreview()
    if (!pointers.size) multi = false
  }
  canvas.addEventListener('lostpointercapture', lost, { signal })
  canvas.addEventListener('pointercancel', lost, { signal })
  canvas.addEventListener('wheel', event => {
    const state = context()
    if (!state) return
    event.preventDefault()
    zoom(state.camera, Math.exp(-event.deltaY * .001), event.clientX, event.clientY)
  }, { signal, passive: false })
  window.addEventListener('blur', cancel, { signal })

  return {
    select, cancel,
    zoom(factor: number) {
      const state = context()
      if (state) {
        const { x, y } = midpoint()
        zoom(state.camera, factor, x, y)
      }
    },
    center(): Point {
      const state = context()
      if (!state) return { x: 281, z: 738 }
      const point = state.level.worldToLocal(new T.Vector3(state.camera.position.x, 0, state.camera.position.z))
      return { x: point.x, z: point.z }
    },
    keepSelectionInView() {
      const state = context()
      if (!state || !selected || drag || !selection.visible) return
      const world = state.level.localToWorld(new T.Vector3(selected.x, 0, selected.z))
      const camera = state.camera
      camera.updateMatrixWorld()
      const projected = world.project(camera)
      const x = T.MathUtils.clamp(projected.x, -.82, .82)
      const y = T.MathUtils.clamp(projected.y, -.82, .82)
      camera.position.x += (projected.x - x) * (camera.right - camera.left) / (2 * camera.zoom)
      camera.position.z -= (projected.y - y) * (camera.top - camera.bottom) / (2 * camera.zoom)
    },
    focus(item: Item) {
      const state = context()
      if (!state || state.floor !== item.floor) return
      const point = state.level.localToWorld(new T.Vector3(item.x, 0, item.z))
      state.camera.position.x = point.x
      state.camera.position.z = point.z
      draw()
    },
    dispose() {
      cancel()
      selection.removeFromParent()
      outlineGeometry.dispose()
      markerGeometry.dispose()
      solid.dispose()
      invalid.dispose()
    },
  }
}
