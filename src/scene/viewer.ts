import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createShell } from './shell'
import { createThumbnails } from './thumbnails'
import { createFurniture } from './furniture'
import type { Design } from '../model/types'
import { routes, type Route } from './routes'
import { createPlanInteraction, planCamera, type EditorCallbacks } from './plan-editor'
import { DEFAULT_WIDTH, UPPER_OFFSET, scaleFor, toWorld } from '../model/plan'
import type { Item } from '../model/types'

export type ViewerScene = ReturnType<typeof createViewerScene>
export type Pose = {
  position: T.Vector3
  rotation: T.Euler
  target: T.Vector3
  magnification: number
}

const walkStarts = {
  lower: [212, 1210, 0], upper: [182, 1098, 0],
  living: [230, 706, 0], kitchen: [208, 845, Math.PI + .35],
  bedroom: [365, 745, -.2], room1: [307, 1112, Math.PI + .36], room2: [170, 396, -.25],
}
const children = {
  room1: { camera: [807, 135, 1083], yaw: Math.PI + .39, pitch: -.21, light: [823, 126, 1318], fov: 72 },
  room2: { camera: [674, 126, 375], yaw: -.297, pitch: -.195, light: [641, 128, 159], fov: 70 },
}

export function createViewerScene(canvas: HTMLCanvasElement, stick: HTMLButtonElement, thumb: HTMLElement, initial: Design, callbacks: EditorCallbacks) {
  const shell = createShell(canvas)
  const { scene, renderer, levels, walls, ceilings, exteriors, skyLight, daylight, sun } = shell
  const furniture = createFurniture(levels, shell.template)
  const thumbnails = createThumbnails(renderer, shell.template)
  furniture.sync(initial.id, initial.items)
  const events = new AbortController()
  const { signal } = events
  const target = new T.Vector3()
  const roomOrigin = new T.Vector3()
  const keys = new Set<string>()
  const axis = new T.Vector2()
  const pointers = new Map<number, PointerEvent>()
  let view: Route = 'lower'
  let camera: T.PerspectiveCamera | T.OrthographicCamera
  let orbit: OrbitControls | undefined
  let width = DEFAULT_WIDTH, finish = -1, baseFov = 0, w = 0, h = 0
  let editing = false, walking = false, panning = false, blocked = false
  let lastStep = 0, frame = 0, stickId: number | undefined
  let shownDesign = initial.id
  const plan = createPlanInteraction(canvas, furniture, () => {
    if (!editing || !(camera instanceof T.OrthographicCamera)) return
    const floor = routes[view].floor
    return { camera, floor, level: levels[floor === 'upper' ? 1 : 0] }
  }, draw, callbacks, signal)

  let renderRequest = 0
  let disposed = false
  function draw() {
    if (!disposed && !renderRequest) renderRequest = requestAnimationFrame(render)
  }

  function render() {
    renderRequest = 0
    if (walking) daylight.position.copy(camera.position)
    const { x, z } = camera.position.clone().sub(target).normalize()
    const near: Record<string, boolean> = { left: x < -.08, right: x > .08, front: z > .08, back: z < -.08, inside: false }
    for (const { m, h, side } of walls) {
      if (!h) m.visible = camera instanceof T.PerspectiveCamera || !near[side]
      else {
        m.scale.y = editing ? (side === 'inside' ? 27 : 18) : camera instanceof T.PerspectiveCamera ? h : near[side] ? 12 : side === 'inside' ? 132 : h
        m.position.y = m.scale.y / 2
      }
    }
    shell.renderModel(camera)
  }

  function stop() {
    keys.clear()
    const id = stickId
    stickId = undefined
    if (id !== undefined && stick.hasPointerCapture(id)) stick.releasePointerCapture(id)
    axis.set(0, 0)
    thumb.style.transform = ''
    cancelAnimationFrame(frame)
    frame = 0
  }

  function releasePointers() {
    const ids = [...pointers.keys()]
    pointers.clear()
    for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
  }

  function setPan(value: boolean) {
    panning = value
    if (orbit) {
      orbit.mouseButtons.LEFT = value ? T.MOUSE.PAN : T.MOUSE.ROTATE
      orbit.touches.ONE = value ? T.TOUCH.PAN : T.TOUCH.ROTATE
    }
  }

  function setFinish(value: number, redraw = true) {
    if (finish === value) return
    finish = value
    for (const floor of shell.floors) {
      floor.material.map = shell.finishes[value]
      floor.material.color.set(0xffffff)
      floor.material.needsUpdate = true
    }
    if (redraw) draw()
  }

  function change(next: Route, walk: boolean, calibration: number, nextFinish: number, keepPan = false, overhead = false) {
    plan.cancel()
    editing = overhead
    stop()
    releasePointers()
    view = next
    walking = walk
    width = calibration
    const upper = routes[next].floor === 'upper'
    const bedroom = view === 'bedroom'
    const child = view === 'room1' || view === 'room2' ? children[view] : undefined
    const inner = walking || view !== 'lower' && view !== 'upper'
    shell.bedroomDoor.visible = shell.kidsDoors.visible = !walking
    shell.hallCeiling.visible = walking
    shell.kidsShell.visible = walking || !!child
    exteriors.forEach(group => { group.visible = inner })
    shell.entryPlants.visible = inner
    shell.officeGlass.scale.y = inner ? 1 : .46
    shell.landing.visible = shell.bathBottles.visible = shell.bathWalls.visible = inner
    shell.hallStorage.scale.y = inner ? 1 : .62
    shell.laundry.scale.y = inner ? 1 : .74
    furniture.setCutaway(!inner)
    shell.kidsCabinets.scale.y = walking || child ? 1 : 118 / (247 * 396 / 420)
    shell.suite.scale.y = walking || bedroom ? 1 : .64
    shell.wardrobe.scale.y = walking || bedroom ? 1 : 118 / (247 * 396 / 420)
    setFinish(nextFinish, false)
    levels[0].visible = !upper
    levels[1].visible = upper
    const scale = scaleFor(width)
    const worldX = (x: number) => toWorld({ x, z: 0 }, width).x
    const worldZ = (z: number) => toWorld({ x: 0, z }, width).z
    for (const level of levels) {
      level.scale.set(scale, 1, scale)
      level.position.set(worldX(0), 0, worldZ(0))
    }
    ceilings.forEach(mesh => { mesh.visible = walking || inner && !child })
    orbit?.dispose()
    // OrbitControls restores inline touch-action on disposal. The canvas stylesheet
    // also suppresses native gestures in Walk, room views, and the furniture plan.
    canvas.style.removeProperty('touch-action')
    orbit = undefined
    const aspect = measure()
    sun.position.set(760, 1200, 250)
    if (inner && !upper) sun.position.set(678, 372, -560)
    sun.intensity = inner && !upper ? 2.45 : 1.84
    skyLight.intensity = inner ? 2.27 : 1.76
    daylight.visible = inner
    daylight.intensity = view === 'living' ? 29000 : 14500
    if (editing) {
      scene.background = null
      camera = planCamera(aspect, w, h, routes[next].floor, width)
      target.set(camera.position.x, 0, camera.position.z)
    } else if (walking) {
      const [x, z, yaw] = walkStarts[view]
      baseFov = aspect < 1 ? 84 : 70
      camera = new T.PerspectiveCamera(baseFov, aspect, 1, 3500)
      camera.position.set(worldX(x), 150, worldZ(z))
      camera.rotation.set(-.12, yaw, 0, 'YXZ')
      scene.background = new T.Color(0xe5eef1)
      skyLight.intensity = 2.7
      daylight.intensity = 3400
    } else if (child) {
      const [x, y, z] = child.camera, [lx, ly, lz] = child.light
      daylight.position.set(worldX(lx - UPPER_OFFSET), ly, worldZ(lz))
      daylight.intensity = 3400
      baseFov = 2 * Math.atan(Math.tan(child.fov * Math.PI / 360) * Math.max(1, .75 / aspect)) * 180 / Math.PI
      camera = new T.PerspectiveCamera(baseFov, aspect, 1, 3500)
      camera.position.set(worldX(x - UPPER_OFFSET), y, worldZ(z))
      camera.rotation.set(child.pitch, child.yaw, 0, 'YXZ')
      scene.background = new T.Color(view === 'room1' ? 0xe1ebd9 : 0xe3edf6)
    } else if (bedroom) {
      daylight.position.set(worldX(844 - UPPER_OFFSET), 132, worldZ(481))
      daylight.intensity = 5200
      baseFov = 2 * Math.atan(426.5 / 897 * Math.max(1, 1.5 / aspect)) * 180 / Math.PI
      camera = new T.PerspectiveCamera(baseFov, aspect, 1, 3500)
      camera.position.set(worldX(894 - UPPER_OFFSET), 125, worldZ(429))
      camera.rotation.set(0, Math.PI, 0, 'YXZ')
      scene.background = new T.Color(0xe5eef1)
    } else if (inner) {
      const living = view === 'living'
      daylight.position.set(281, 125, worldZ(living ? 338 : 886))
      baseFov = 2 * Math.atan(426.5 / (living ? 710 : 724) * Math.max(1, 1.5 / aspect)) * 180 / Math.PI
      camera = new T.PerspectiveCamera(baseFov, aspect, 1, 3500)
      camera.position.set(worldX(living ? 253 : 232), living ? 134 : 137, worldZ(living ? 761 : 561))
      camera.rotation.set(-.09, living ? -.072 : Math.PI + .16, 0, 'YXZ')
      scene.background = new T.Color(0xe5eef1)
    } else {
      scene.background = null
      const portrait = aspect < 1.1
      const span = Math.max(portrait ? 1490 : 960, (portrait ? 870 : 1490) / aspect) * Math.max(.84, scale)
      camera = new T.OrthographicCamera(-span * aspect / 2, span * aspect / 2, span / 2, -span / 2, 1, 5500)
      target.set(281, 84, upper ? 738 : 738 - 55 * scale)
      camera.position.copy(target).add(portrait ? new T.Vector3(435, 2100, 1040) : new T.Vector3(1450, 1950, 550))
      orbit = new OrbitControls(camera, canvas)
      orbit.target.copy(target)
      orbit.maxPolarAngle = 1.43
      orbit.minZoom = .5
      orbit.maxZoom = 6
      orbit.addEventListener('change', () => {
        if (orbit) target.copy(orbit.target)
        draw()
      })
      orbit.update()
    }
    if (camera instanceof T.PerspectiveCamera) {
      target.set(0, 0, 0)
      roomOrigin.copy(camera.position)
    }
    setPan(keepPan && panning)
    draw()
  }

  function measure() {
    w = Math.max(canvas.clientWidth, 1)
    h = Math.max(canvas.clientHeight, 1)
    renderer.setSize(w, h, false)
    return w / h
  }

  function zoom(factor: number) {
    if (camera instanceof T.PerspectiveCamera) camera.fov = T.MathUtils.clamp(camera.fov / factor, 25, Math.max(baseFov, 95))
    else if (editing) { plan.zoom(factor); return }
    else camera.zoom = T.MathUtils.clamp(camera.zoom * factor, .5, 6)
    camera.updateProjectionMatrix()
    draw()
  }

  function pose(): Pose {
    return {
      position: camera.position.clone(),
      rotation: camera.rotation.clone(),
      target: target.clone(),
      magnification: camera instanceof T.PerspectiveCamera ? baseFov / camera.fov : camera.zoom,
    }
  }

  function restore(saved: Pose, keepOrientation = true) {
    if (camera instanceof T.PerspectiveCamera) {
      camera.rotation.copy(saved.rotation)
      camera.position.copy(saved.position)
    } else if (orbit) {
      if (keepOrientation) camera.position.copy(saved.position)
      else camera.position.sub(target).add(saved.target)
      orbit.target.copy(saved.target)
      orbit.update()
      target.copy(saved.target)
    }
    zoom(saved.magnification)
  }

  const resize = new ResizeObserver(() => {
    if (!camera || w === canvas.clientWidth && h === canvas.clientHeight) return
    const saved = pose()
    if (editing) {
      const aspect = measure()
      camera = planCamera(aspect, w, h, routes[view].floor, width)
      camera.position.copy(saved.position)
      camera.zoom = saved.magnification
      camera.updateProjectionMatrix()
      plan.keepSelectionInView()
      draw()
      return
    }
    const sameOrientation = (w / h < 1.1) === (canvas.clientWidth / canvas.clientHeight < 1.1)
    change(view, walking, width, finish, true)
    restore(saved, sameOrientation)
  })
  resize.observe(canvas)

  function panRoom(dx: number, dy: number, cam: T.PerspectiveCamera) {
    const scale = 280 * Math.tan(cam.fov * Math.PI / 360) / h
    cam.translateX(-dx * scale)
    cam.translateY(dy * scale)
    cam.position.sub(roomOrigin).clampLength(0, 55 * Math.min(1, width / 420)).add(roomOrigin)
  }

  function startMoving() {
    if (frame) return
    lastStep = performance.now()
    frame = requestAnimationFrame(step)
  }

  function step(now: number) {
    frame = 0
    const pressed = (a: string, b: string) => Number(keys.has(a) || keys.has(b))
    const x = axis.x + pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft')
    const z = axis.y + pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp')
    if (!x && !z) return
    const distance = 115 * Math.min(.08, Math.max(0, now - lastStep) / 1000) / Math.max(1, Math.hypot(x, z))
    lastStep = now
    const sin = Math.sin(camera.rotation.y), cos = Math.cos(camera.rotation.y)
    camera.position.x += (x * cos + z * sin) * distance
    camera.position.z += (z * cos - x * sin) * distance
    draw()
    frame = requestAnimationFrame(step)
  }

  function steer(event: PointerEvent) {
    if (event.pointerId !== stickId) return
    const rect = stick.getBoundingClientRect()
    axis.set(event.clientX - rect.left - rect.width / 2, event.clientY - rect.top - rect.height / 2)
    if (axis.length() < 5) axis.set(0, 0)
    axis.divideScalar(Math.max(30, axis.length()))
    thumb.style.transform = `translate(${axis.x * 30}px,${axis.y * 30}px)`
    startMoving()
  }

  document.addEventListener('keydown', event => {
    if (!walking || blocked || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof Element && event.target.closest('input,select,textarea,[contenteditable],dialog'))) return
    if (!['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) return
    event.preventDefault()
    keys.add(event.code)
    startMoving()
  }, { signal })
  document.addEventListener('keyup', event => {
    if (keys.delete(event.code) && keys.size) startMoving()
  }, { signal })
  document.addEventListener('visibilitychange', stop, { signal })
  window.addEventListener('blur', stop, { signal })
  stick.addEventListener('pointerdown', event => {
    if (stickId !== undefined || event.button !== 0) return
    stickId = event.pointerId
    stick.setPointerCapture(stickId)
    steer(event)
  }, { signal })
  stick.addEventListener('pointermove', steer, { signal })
  stick.addEventListener('lostpointercapture', event => {
    if (event.pointerId !== stickId) return
    stickId = undefined
    axis.set(0, 0)
    thumb.style.transform = ''
    if (keys.size) startMoving()
  }, { signal })
  canvas.addEventListener('contextmenu', event => event.preventDefault(), { signal })
  canvas.addEventListener('pointerdown', event => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    pointers.set(event.pointerId, event)
    canvas.setPointerCapture(event.pointerId)
  }, { signal })
  canvas.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId)
    if (!previous || !(camera instanceof T.PerspectiveCamera)) return
    pointers.set(event.pointerId, event)
    const dx = event.clientX - previous.clientX, dy = event.clientY - previous.clientY
    if (pointers.size === 2) {
      if (!walking) panRoom(dx / 2, dy / 2, camera)
      const other = [...pointers.values()].find(point => point !== event)!
      const distance = (point: PointerEvent) => Math.hypot(other.clientX - point.clientX, other.clientY - point.clientY)
      const before = distance(previous), after = distance(event)
      zoom(before && after ? after / before : 1)
    } else if (pointers.size === 1) {
      if (!walking && (panning || event.buttons === 2 || event.shiftKey || event.ctrlKey || event.metaKey)) {
        panRoom(dx, dy, camera)
      } else {
        camera.rotation.y += dx * .004
        camera.rotation.x = T.MathUtils.clamp(camera.rotation.x + dy * .004, -1.37, 1.37)
      }
      draw()
    }
  }, { signal })
  canvas.addEventListener('lostpointercapture', event => pointers.delete(event.pointerId), { signal })
  canvas.addEventListener('wheel', event => {
    if (!(camera instanceof T.PerspectiveCamera)) return
    event.preventDefault()
    zoom(Math.exp(-event.deltaY * .001))
  }, { signal, passive: false })

  return {
    thumbnail: thumbnails.thumbnail,
    change, zoom, pose, restore, setPan, setFinish,
    reset: () => change(view, walking, width, finish, false, editing),
    plan,
    select(item: Item | undefined) {
      plan.select(item)
      if (editing) draw()
    },
    setBlocked(value: boolean) {
      blocked = value
      if (value) { stop(); plan.cancel() }
    },
    setDesign(design: Design) {
      if (design.id !== shownDesign) {
        plan.cancel()
        plan.select(undefined)
        shownDesign = design.id
      }
      if (furniture.sync(design.id, design.items)) draw()
    },
    setFurniture(value: boolean) {
      if (furniture.setVisibility(value)) draw()
    },
    dispose() {
      disposed = true
      stop()
      releasePointers()
      events.abort()
      cancelAnimationFrame(renderRequest)
      resize.disconnect()
      orbit?.dispose()
      canvas.style.removeProperty('touch-action')
      plan.dispose()
      furniture.dispose()
      thumbnails.dispose()
      shell.dispose()
    },
  }
}
