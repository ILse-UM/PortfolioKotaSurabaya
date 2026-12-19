import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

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

export default function GlbPreview({ file, name }: { file: string; name: string }) {
  const host = useRef<HTMLDivElement>(null)
  const zoomBy = useRef<(f: number) => void>(() => {})
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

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
    const render = () => renderer.render(scene,camera)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = false
    controls.screenSpacePanning = true
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }
    controls.minDistance = .08
    controls.maxDistance = 6
    controls.addEventListener('change', render)
    zoomBy.current = f => {
      const off = camera.position.clone().sub(controls.target)
      off.setLength(Math.min(6, Math.max(.08, off.length() / f)))
      camera.position.copy(controls.target).add(off)
      controls.update()
    }
    function resize() {
      if (!element) return
      const width = Math.max(1,element.clientWidth), height = Math.max(1,element.clientHeight)
      camera.aspect = width/height
      camera.updateProjectionMatrix()
      renderer.setSize(width,height,false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      render()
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
        const fov = THREE.MathUtils.degToRad(camera.fov)
        const aspect = camera.aspect
        const distance = .6/Math.sin(Math.min(fov,2*Math.atan(Math.tan(fov/2)*aspect))/2)
        camera.position.set(Math.sin(.61)*distance*.85,distance*.53,Math.cos(.61)*distance*.85)
        controls.target.set(0,0,0)
        controls.update()
        render()
        setStatus('ready')
      } catch {
        if (!abort.signal.aborted) setStatus('error')
      }
    })()

    return () => {
      abort.abort()
      observer.disconnect()
      controls.dispose()
      if (model) disposeModel(model)
      renderer.domElement.removeEventListener('webglcontextlost', contextLost)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    }
  }, [file])

  return <div className="relative min-h-[300px] flex-1 bg-[#eeeeec] lg:min-h-0">
    <div ref={host} role="img" aria-label={`Model tiga dimensi ${name}`} className="absolute inset-0 overflow-hidden"/>
    <div className="absolute right-3 top-3 grid overflow-hidden rounded-lg border border-forest/15 bg-white shadow-sm">
      {([['Perbesar', 1.4, 'M12 5v14M5 12h14'], ['Perkecil', 1 / 1.4, 'M5 12h14']] as const).map(([label, f, d]) => <button key={label} type="button" aria-label={label} onClick={() => zoomBy.current(f)} className="grid size-11 place-items-center border-b border-forest/10 last:border-0 hover:bg-[#e7eee3]"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d={d}/></svg></button>)}
    </div>
    {status!=='ready' && <p role="status" className="absolute inset-x-3 bottom-3 w-fit rounded bg-paper px-3 py-2 text-sm font-semibold">{status==='loading' ? 'Memuat model 3D…' : 'Model 3D tidak dapat ditampilkan di perangkat ini.'}</p>}
  </div>
}
