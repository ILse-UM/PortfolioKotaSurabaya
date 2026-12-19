import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

function disposeModel(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    geometries.add(object.geometry)
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      materials.add(material)
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
    }
  })
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
    texture.dispose()
  }
  for (const material of materials) material.dispose()
  for (const geometry of geometries) geometry.dispose()
}

export default function GlbPreview({ file, name, angle }: { file: string; name: string; angle: number }) {
  const host = useRef<HTMLDivElement>(null)
  const draw = useRef<((angle: number) => void) | null>(null)
  const latestAngle = useRef(angle)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    latestAngle.current = angle
    draw.current?.(angle)
  }, [angle])

  useEffect(() => {
    const element = host.current
    if (!element) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({antialias:true})
    } catch {
      setStatus('error')
      return
    }
    const abort = new AbortController()
    const scene = new THREE.Scene()
    scene.background = new THREE.Color('#eeeeec')
    const camera = new THREE.PerspectiveCamera(38,1,.01,30)
    const sun = new THREE.DirectionalLight(0xffffff,2.2)
    sun.position.set(3,5,4)
    scene.add(new THREE.HemisphereLight(0xffffff,0xb2afa4,2),sun)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.75))
    element.append(renderer.domElement)
    let model: THREE.Object3D | null = null
    const render = (degrees: number) => {
      const radians = THREE.MathUtils.degToRad(degrees)
      const verticalFov = THREE.MathUtils.degToRad(camera.fov)
      const horizontalFov = 2*Math.atan(Math.tan(verticalFov/2)*camera.aspect)
      const distance = .6/Math.sin(Math.min(verticalFov,horizontalFov)/2)
      camera.position.set(Math.sin(radians)*distance*.85,distance*.53,Math.cos(radians)*distance*.85)
      camera.lookAt(0,0,0)
      renderer.render(scene,camera)
    }
    draw.current = render
    function resize() {
      if (!element) return
      const width = Math.max(1,element.clientWidth), height = Math.max(1,element.clientHeight)
      camera.aspect = width/height
      camera.updateProjectionMatrix()
      renderer.setSize(width,height,false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      render(latestAngle.current)
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    resize()
    renderer.domElement.addEventListener('webglcontextlost', contextLost)
    function contextLost() { setStatus('error') }

    void (async () => {
      try {
        const response = await fetch(`/models/${file}`,{signal:abort.signal})
        if (!response.ok) throw new Error('Model unavailable')
        const asset = await new GLTFLoader().parseAsync(await response.arrayBuffer(),'')
        if (abort.signal.aborted) { disposeModel(asset.scene); return }
        model = asset.scene
        const sphere = new THREE.Box3().setFromObject(model).getBoundingSphere(new THREE.Sphere())
        if (!Number.isFinite(sphere.radius) || sphere.radius<=0) throw new Error('Empty model')
        const centered = new THREE.Group()
        centered.add(model)
        centered.position.copy(sphere.center).multiplyScalar(-1/(sphere.radius*2))
        centered.scale.setScalar(1/(sphere.radius*2))
        scene.add(centered)
        render(latestAngle.current)
        setStatus('ready')
      } catch {
        if (!abort.signal.aborted) setStatus('error')
      }
    })()

    return () => {
      abort.abort()
      observer.disconnect()
      draw.current = null
      if (model) disposeModel(model)
      renderer.domElement.removeEventListener('webglcontextlost', contextLost)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [file])

  return <div className="relative min-h-[300px] flex-1 bg-[#eeeeec] lg:min-h-0">
    <div ref={host} role="img" aria-label={`Model tiga dimensi ${name}`} className="absolute inset-0 overflow-hidden"/>
    {status!=='ready' && <p role="status" className="absolute inset-x-3 bottom-3 w-fit rounded bg-paper px-3 py-2 text-sm font-semibold">{status==='loading' ? 'Memuat model 3D…' : 'Model 3D tidak dapat ditampilkan di perangkat ini.'}</p>}
  </div>
}
