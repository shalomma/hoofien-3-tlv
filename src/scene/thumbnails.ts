import * as T from 'three'
import { catalogMembers, kidsSet, type CatalogChoice, type CatalogId } from '../model/catalog'
import { fromCm, rotationY } from '../model/plan'

// Render each visible catalog piece once, without moving the apartment camera
// or creating a WebGL context per card.
export function createThumbnails(renderer: T.WebGLRenderer, template: (id: CatalogId) => { origin: T.Group }) {
  const cache = new Map<CatalogChoice, string>()
  const scene = new T.Scene()
  const light = new T.DirectionalLight(0xfff8ef, 2.1)
  light.position.set(-2, 4, -3)
  scene.add(light, new T.HemisphereLight(0xffffff, 0xe3dcd1, 1.85))
  const width = 240, height = 160
  const target = new T.WebGLRenderTarget(width, height, { samples: 4, colorSpace: T.SRGBColorSpace })
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  function thumbnail(id: CatalogChoice) {
    const cached = cache.get(id)
    if (cached) return cached
    const visual = new T.Group()
    for (const member of catalogMembers(id)) {
      const piece = template(member.catalogId).origin.children[0].clone()
      piece.position.x = fromCm(member.xCm)
      piece.rotation.y = rotationY(member.yawDeg)
      visual.add(piece)
    }
    const bounds = new T.Box3().setFromObject(visual, true)
    const center = bounds.getCenter(new T.Vector3())
    const camera = new T.OrthographicCamera(-1.5, 1.5, 1, -1, 1, 5000)
    if (id === kidsSet.id) camera.position.set(-850, 840, -2050)
    else if (id === 'amit-crib') camera.position.set(-2200, 750, -1150)
    else if (id === 'kids-bed') camera.position.set(2000, 950, -1300)
    else camera.position.set(1200, 950, -2000)
    camera.position.add(center)
    camera.lookAt(center)
    camera.updateMatrixWorld()
    const size = bounds.applyMatrix4(camera.matrixWorldInverse).getSize(new T.Vector3())
    camera.zoom = .92 * Math.min(3 / size.x, 2 / size.y)
    camera.updateProjectionMatrix()

    const pixels = new Uint8Array(width * height * 4)
    const previous = renderer.getRenderTarget()
    scene.add(visual)
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
    } finally {
      renderer.setRenderTarget(previous)
      scene.remove(visual)
    }
    const context = canvas.getContext('2d')!
    const image = context.createImageData(width, height)
    // WebGL reads rows from the bottom up.
    const stride = width * 4
    for (let y = 0; y < height; y++) {
      image.data.set(pixels.subarray(y * stride, (y + 1) * stride), (height - 1 - y) * stride)
    }
    context.putImageData(image, 0, 0)
    const url = canvas.toDataURL()
    cache.set(id, url)
    return url
  }

  return { thumbnail, dispose: () => target.dispose() }
}
