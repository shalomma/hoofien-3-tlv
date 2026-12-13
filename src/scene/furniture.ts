import * as T from 'three'
import { catalog, type CatalogId } from '../model/catalog'
import { rotationY, type Floor } from '../model/plan'
import type { Item } from '../model/types'

type Template = { origin: T.Group; cutawayHeight: number; shades: number[] }
type Instance = {
  root: T.Group
  visual: T.Object3D
  cutawayHeight: number
  finishes: { material: T.MeshStandardMaterial; original: T.Color }[]
  item: Item
}
const levelIndex = { lower: 0, upper: 1 }

export function createFurniture(levels: readonly T.Group[], template: (id: CatalogId) => Template) {
  const instances = new Map<string, Instance>()
  const active = new T.Raycaster()
  let designId = ''
  let cutaway = true
  let shown = true

  function add(item: Item): Instance {
    const { origin, cutawayHeight, shades } = template(item.catalogId)
    const root = origin.clone(true)
    const visual = root.children[0]
    const base = new T.Color(catalog[item.catalogId].color).getHex()
    const slot = new Set([base, ...shades])
    const used = new Map<T.MeshStandardMaterial, T.MeshStandardMaterial>()
    visual.traverse(object => {
      if (!(object instanceof T.Mesh) || !(object.material instanceof T.MeshStandardMaterial)) return
      if (!slot.has(object.material.color.getHex())) return
      const original = object.material
      if (!used.has(original)) used.set(original, original.clone())
      object.material = used.get(original)!
    })
    const finishes = [...used].map(([original, material]) => ({ material, original: original.color }))
    levels[levelIndex[item.floor]].add(root)
    root.visible = shown
    return { root, visual, cutawayHeight, finishes, item }
  }

  function update(instance: Instance, item: Item, tint = true) {
    const { root, visual, cutawayHeight, finishes } = instance
    const entry = catalog[item.catalogId]
    root.position.set(item.x, 0, item.z)
    root.rotation.y = rotationY(item.yawDeg)
    root.scale.set(item.width / entry.width, item.height / entry.height, item.depth / entry.depth)
    visual.scale.y = cutaway ? cutawayHeight : 1
    if (tint) {
      const base = new T.Color(entry.color)
      const selected = new T.Color(item.color)
      for (const { original, material } of finishes) {
        material.color.setRGB(
          T.MathUtils.clamp(selected.r + original.r - base.r, 0, 1),
          T.MathUtils.clamp(selected.g + original.g - base.g, 0, 1),
          T.MathUtils.clamp(selected.b + original.b - base.b, 0, 1),
        )
      }
    }
  }

  function remove(instance: Instance) {
    instance.root.removeFromParent()
    for (const { material } of instance.finishes) material.dispose()
  }

  function dispose() {
    instances.forEach(remove)
    instances.clear()
  }

  return {
    sync(id: string, items: readonly Item[]) {
      let changed = id !== designId
      if (changed) {
        dispose()
        designId = id
      }
      const incoming = new Map(items.map(item => [item.id, item]))
      for (const [key, instance] of instances) {
        const item = incoming.get(key)
        if (!item || item.catalogId !== instance.item.catalogId || item.floor !== instance.item.floor) {
          remove(instance)
          instances.delete(key)
          changed = true
        }
      }
      for (const item of items) {
        let instance = instances.get(item.id)
        if (instance?.item === item) continue
        if (!instance) {
          instance = add(item)
          instances.set(item.id, instance)
          update(instance, item)
        } else update(instance, item, instance.item.color !== item.color)
        instance.item = item
        changed = true
      }
      return changed
    },
    setVisibility(value: boolean) {
      if (shown === value) return false
      shown = value
      for (const { root } of instances.values()) root.visible = shown
      return true
    },
    setCutaway(value: boolean) {
      cutaway = value
      for (const instance of instances.values()) instance.visual.scale.y = cutaway ? instance.cutawayHeight : 1
    },
    preview(item: Item) {
      const instance = instances.get(item.id)
      if (instance) update(instance, item, instance.item.color !== item.color)
    },
    revert(id: string) {
      const instance = instances.get(id)
      if (instance) update(instance, instance.item)
    },
    pick(floor: Floor, ray: T.Ray): Item | undefined {
      levels[levelIndex[floor]].updateMatrixWorld(true)
      active.ray.copy(ray)
      let closest: Item | undefined
      let distance = Infinity
      for (const { item, visual, root } of instances.values()) {
        if (item.floor !== floor || !root.visible) continue
        const hit = active.intersectObject(visual, true)[0]
        if (!hit) continue
        const rug = catalog[item.catalogId].category === 'Rugs'
        const closestRug = closest && catalog[closest.catalogId].category === 'Rugs'
        if (!closest || (!rug && closestRug) || (rug === closestRug && hit.distance < distance)) {
          closest = item
          distance = hit.distance
        }
      }
      return closest
    },
    dispose,
  }
}
