import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as maplibre from 'maplibre-gl'
import type { Map as LibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import shp from 'shpjs'

type Point = [number, number]
type Volume = { rings: Point[][]; base: number; height: number }
const facilityTypes = ['Kolam retensi', 'IPLT', 'Bank sampah', 'TPS3R', 'Air bersih'] as const
type Category = (typeof facilityTypes)[number] | 'Impor'
type Place = { id: string; name: string; category: Category; area: string; position: Point; description: string; volumes: Volume[]; imported?: boolean }
const filters = ['Semua', ...facilityTypes] as const
type Filter = 'Semua' | Category
const markerColors: Record<Category,string> = { 'Kolam retensi': '#245b80', IPLT: '#804a2d', 'Bank sampah': '#27624f', TPS3R: '#584278', 'Air bersih': '#236b72', Impor: '#454545' }

// Points.shp (WGS84), with feature names from Points.dbf, in source order.
const sourcePoints: [string, number, number, number][] = [
  ['Kolam Retensi Sumber Sari',119.42213888900005,-1.4354722219999303,0],
  ['Kolam Retensi Karave',119.413555556,-1.4836111109999592,0],
  ['Kolam Retensi Balanti',119.37593333300003,-1.5712499999999636,0],
  ['IPLT',119.37465889100008,-1.572751581999967,1],
  ['Bank Sampah 7',119.33996014100002,-1.5137503949999314,2],
  ['Bank Sampah 2',119.32744095400007,-1.593000682999957,2],
  ['TPS3R 1',119.33312285800002,-1.4772222219999662,3],
  ['Bank Sampah 1',119.35792279300004,-1.4685441999999398,2],
  ['Bank Sampah 5',119.46585879400004,-1.508290354999929,2],
  ['Bank Sampah 4',119.4275873150001,-1.6007791189999807,2],
  ['Bank Sampah 3',119.36403471400003,-1.4898881939999455,2],
  ['Bank Sampah 6',119.41242461000003,-1.5615347089999432,2],
  ['Bank Sampah 8',119.38253956300002,-1.6210444149999717,2],
  ['TPS3R 2',119.3720434080001,-1.5671036929999786,3],
  ['IPAM Sub Unit IKK Rencana',119.47050737200003,-1.491654303999951,4],
  ['IKK Baras',119.32295542600002,-1.608597490999955,4],
  ['IPAM Rencana Bulu Taba',119.40690466800004,-1.480293010999958,5],
  ['RWH Komunal Balanti',119.44991666700002,-1.597722221999959,6],
]
const places: Place[] = sourcePoints.map(([name,lng,lat,symbol],i)=>({
  id: `point-${i+1}`, name, position:[lng,lat], category: facilityTypes[Math.min(symbol,4)],
  area: '5 Aspek', description: 'Shapefile menyediakan koordinat titik, tanpa geometri untuk model 3D.', volumes: [],
}))
const galleryLandmarks = [
  { name: 'Tugu Pahlawan', category: 'Sejarah', area: 'Bubutan', description: 'Monumen yang mengenang perjuangan rakyat Surabaya dalam peristiwa 10 November 1945.' },
  { name: 'House of Sampoerna', category: 'Arsitektur', area: 'Krembangan', description: 'Bangunan berarsitektur kolonial yang menjadi bagian dari lanskap bersejarah Surabaya Utara.' },
  { name: 'Jembatan Suramadu', category: 'Infrastruktur', area: 'Kenjeran', description: 'Jembatan di atas Selat Madura yang menghubungkan Surabaya dengan Pulau Madura.' },
]

function pointExtent(entries: Place[]) {
  const xs = entries.map(p=>p.position[0]), ys = entries.map(p=>p.position[1])
  const dx = Math.max(.001,(Math.max(...xs)-Math.min(...xs))*.18), dy = Math.max(.001,(Math.max(...ys)-Math.min(...ys))*.18)
  return { west:Math.min(...xs)-dx, east:Math.max(...xs)+dx, south:Math.min(...ys)-dy, north:Math.max(...ys)+dy }
}
const region = pointExtent(places)
const initialCenter: Point = [(region.east+region.west)/2,(region.north+region.south)/2]
const shell = 'mx-auto w-full max-w-[1440px] px-5 sm:px-10 lg:px-[72px]'
const snapshots = [
  { file: 'editorial-0', label: 'Jalan Kota Lama', alt: 'Pesepeda melintas di depan bangunan kolonial Kota Lama' },
  { file: 'editorial-1', label: 'Dapur Surabaya', alt: 'Pedagang menyajikan semangkuk rawon di pasar' },
  { file: 'editorial-2', label: 'Mangrove Wonorejo', alt: 'Jalur kayu di tengah hutan mangrove Wonorejo' },
  { file: 'editorial-3', label: 'Pesisir Kenjeran', alt: 'Perahu nelayan Kenjeran saat matahari terbenam' },
]
const photoStrip = [
  { file: 'kota-lama', label: 'Menyusuri Kota Lama', alt: 'Ilustrasi bangunan kolonial dan pohon palem di Kota Lama Surabaya', wide: true },
  { file: 'kenjeran', label: 'Pagi di Selat Madura', alt: 'Ilustrasi pesisir Kenjeran dengan Jembatan Suramadu di kejauhan saat fajar', wide: true },
  { file: 'surabaya', label: 'Surabaya dari udara', alt: 'Ilustrasi panorama Surabaya dengan Tugu Pahlawan saat senja', wide: false, delay: 180 },
  ...snapshots.map((photo,i)=>({ ...photo, wide:false, delay:300+i*100 })),
]
type GalleryPhoto = { file: string; alt: string }
const PhotoPreviewContext = createContext<(photo: GalleryPhoto) => void>(()=>{})

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    arrow: <><path d="M4 12h15m-6-6 6 6-6 6"/></>,
    diagonal: <path d="M6 18 18 6M8 6h10v10"/>,
    down: <path d="M12 4v15m-6-6 6 6 6-6"/>,
    pin: <><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
    cube: <><path d="m12 2 9 5v10l-9 5-9-5V7Zm0 10 9-5m-9 5L3 7m9 5v10"/></>,
    upload: <><path d="M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></>,
    video: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3Z"/></>,
    plus: <path d="M12 5v14M5 12h14"/>,
    minus: <path d="M5 12h14"/>,
    target: <><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></>,
    menu: <path d="M4 7h16M4 12h16M4 17h16"/>,
    close: <path d="m6 6 12 12M18 6 6 18"/>,
    expand: <path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>,
    rotate: <path d="M3 11a9 9 0 1 1 2 7m-2-7V5m0 6h6"/>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}

function Brand() {
  return <a href="#beranda" aria-label="Surabaya, beranda" className="inline-flex min-h-11 shrink-0 items-center gap-2.5">
    <svg aria-hidden="true" width="42" height="42" viewBox="0 0 42 42" fill="none"><rect width="42" height="42" rx="9" fill="currentColor"/><path d="M10 29h22M13 26h16M17 26l2-13 2-5 2 5 2 13M8 34c3-2 5-2 8 0s5 2 8 0 5-2 10 0" stroke="var(--color-paper)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><circle cx="29.5" cy="12" r="2" fill="var(--color-paper)"/></svg>
    <span className="flex flex-col"><span className="text-[22px] leading-none font-extrabold tracking-[-.055em]">surabaya.</span><span className="mt-1 text-xs leading-none font-semibold tracking-wider">CITY PORTFOLIO</span></span>
  </a>
}

function SectionTag({ children }: { children: ReactNode }) {
  return <p className="flex items-center gap-2.5 text-sm font-extrabold tracking-[.15em] uppercase"><span className="h-[3px] w-6 bg-flame" />{children}</p>
}

function Model({ place, angle }: { place: Place; angle: number }) {
  const geometry = useMemo(() => {
    const pts = place.volumes.flatMap(v => v.rings.flat())
    const bounds = pts.reduce((b,[x,y]) => [Math.min(b[0],x), Math.max(b[1],x), Math.min(b[2],y), Math.max(b[3],y)], [Infinity,-Infinity,Infinity,-Infinity])
    const cx = (bounds[0]+bounds[1])/2, cy = (bounds[2]+bounds[3])/2
    const h = Math.max(...place.volumes.map(v=>v.height))
    const scale = Math.min(155 / Math.max(1, Math.hypot(bounds[1]-bounds[0],bounds[3]-bounds[2])), 112 / Math.max(1,h))
    const rad = angle * Math.PI / 180
    const rotate = ([x,y]: Point) => [(x-cx)*Math.cos(rad)-(y-cy)*Math.sin(rad), (x-cx)*Math.sin(rad)+(y-cy)*Math.cos(rad)]
    const project = (point: Point,z: number) => { const [x,y]=rotate(point); return [150+x*scale, 114+(y*.46-z)*scale+h*scale/2] }
    const path = (pts: number[][]) => `M${pts.map(p=>p.join(',')).join('L')}Z`
    const faces = place.volumes.flatMap(v => {
      const top = v.rings.map(r => path(r.map(p=>project(p,v.height)))).join(' ')
      const sides = v.rings.flatMap((ring, i) => ring.map((a,j) => {
        const b = ring[(j+1)%ring.length]
        const [ax,ay]=rotate(a), [bx,by]=rotate(b)
        const d = [project(a,v.base),project(b,v.base),project(b,v.height),project(a,v.height)]
        return { path: path(d), depth: (ay+by)/2+i*.001, color: bx > ax ? '#8b8b89' : '#575755' }
      }))
      return [{ height:v.height, base:v.base, sides, top }]
    }).sort((a,b)=>a.base-b.base)
    return faces
  }, [angle,place])
  return <div className="relative min-h-[300px] flex-1 overflow-hidden bg-[#eeeeec] bg-[radial-gradient(circle,#b7b7b3_1px,transparent_1px)] bg-size-[14px_14px] lg:min-h-0">
      <svg viewBox="0 0 300 214" className="absolute inset-0 size-full" role="img" aria-label={`Pratinjau tiga dimensi ${place.name}`}>
        <path d="m33 141 117-52 117 52-117 52Z" fill="#ddddd9" stroke="#ababaa"/><path d="M91 115l117 52m0-52L91 167M62 128l117 52M238 128l-117 52M121 102l117 52m-59-52L62 154" stroke="#bfbfbc"/>
        {geometry.map((item,i) => <g key={i} stroke="#383837" strokeWidth=".65" strokeLinejoin="round">
          {item.sides.sort((a,b)=>a.depth-b.depth).map((f,j)=><path key={j} d={f.path} fill={f.color}/>)}
          {item.top && <path d={item.top} fill="#c9c9c5" fillRule="evenodd"/>}
        </g>)}
      </svg>
  </div>
}

function LandmarkPopup({ place, angle, onRotate, onClose }: { place: Place; angle: number; onRotate: (angle: number) => void; onClose: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => { closeButton.current?.focus({ preventScroll: true }) }, [place.id])
  return <div id="landmark-popup" role="dialog" aria-labelledby="landmark-popup-title" onKeyDown={event=>{
    if (event.key === 'Escape') { event.stopPropagation(); onClose() }
  }} className="absolute inset-x-3 bottom-9 z-10 max-w-[360px] rounded-xl border border-forest/20 bg-paper p-4 text-forest shadow-lg sm:left-5 sm:right-auto sm:w-[360px]">
    <button ref={closeButton} type="button" onClick={onClose} aria-label="Tutup detail landmark" className="absolute right-2 top-2 grid size-11 place-items-center rounded-full hover:bg-forest/10"><Icon name="close"/></button>
    <p className="flex items-center gap-2 pr-10 text-xs font-extrabold tracking-wider uppercase"><span className="size-2 shrink-0 rounded-full" style={{background:markerColors[place.category]}}/>{place.category} / {place.area}</p>
    <h3 id="landmark-popup-title" className="mt-1 break-words pr-10 text-2xl leading-tight font-bold tracking-tight">{place.name}</h3>
    <p className="mt-2 text-sm leading-relaxed font-semibold text-moss">{place.description}</p>
    <p className="mt-2 text-sm font-semibold tabular-nums text-moss">{place.position[1].toFixed(6)}° lintang, {place.position[0].toFixed(6)}° bujur</p>
    {place.volumes.length>0 && <div className="mt-2 flex items-center gap-2 border-t border-forest/15">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-bold">Rotasi 3D <input className="h-11 min-w-0 flex-1 cursor-ew-resize accent-forest" type="range" min="0" max="359" value={angle} onChange={event=>onRotate(+event.target.value)} aria-valuetext={`${angle} derajat`}/></label>
      <button type="button" onClick={()=>onRotate(35)} aria-label="Reset rotasi" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-forest/10"><Icon name="rotate" size={16}/></button>
    </div>}
  </div>
}

function PointPreview({ place }: { place: Place }) {
  return <div role="img" aria-label={`Penanda ${place.name}; model 3D tidak tersedia`} className="relative min-h-[300px] flex-1 bg-[#eeeeec] bg-[radial-gradient(circle,#b7b7b3_1px,transparent_1px)] bg-size-[14px_14px] lg:min-h-0">
    <svg aria-hidden="true" viewBox="0 0 300 214" className="absolute inset-0 size-full">
      <path d="m38 141 112-47 112 47-112 47Z" fill="#ddd" stroke="#aaa"/>
      <ellipse cx="150" cy="139" rx="25" ry="9" fill="#c2c2c0"/>
      <g transform="translate(109 58) scale(3.4)" fill={markerColors[place.category]} stroke="#fff" strokeWidth=".6"><path d="M20 10c0 5-8 10-8 10S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5" fill="#fff"/></g>
    </svg>
  </div>
}

function MapView({ visible, selected, detailsId, onPick, children }: { visible: Place[]; selected: string; detailsId?: string; onPick: (id: string, trigger: HTMLButtonElement) => void; children?: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  const instance = useRef<LibreMap | null>(null)
  const markerButtons = useRef(new Map<string, HTMLButtonElement>())
  const pick = useRef(onPick)
  useEffect(() => { pick.current = onPick }, [onPick])
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const fit = (map: LibreMap, entries: Place[] = places) => {
    if (!entries.length) return
    const bounds = new maplibre.LngLatBounds()
    entries.forEach(p=>bounds.extend(p.position))
    map.fitBounds(bounds,{ padding: 58, maxZoom: 13, duration: 0 })
  }
  useEffect(() => {
    if (!host.current) return
    let map: LibreMap | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      map = new maplibre.Map({ container: host.current, style: 'https://tiles.openfreemap.org/styles/positron', center: initialCenter, zoom: 10.8, pitch: 0, bearing: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, scrollZoom: false, attributionControl: { compact: true } })
      instance.current = map
      map.touchZoomRotate.disableRotation()
      timer = setTimeout(()=>setFailed(true), 14000)
      map.on('load', () => {
        if (timer) clearTimeout(timer)
        setFailed(false)
        setReady(true)
      })
    } catch {
      setFailed(true)
    }
    return () => { if (timer) clearTimeout(timer); map?.remove(); instance.current = null }
  }, [])
  const selectedPlace = visible.find(p=>p.id===selected)
  useEffect(() => {
    if (!ready || !instance.current) return
    const all = visible.some(p=>p.imported) ? visible : places
    fit(instance.current,all)
  }, [ready, visible])
  useEffect(() => {
    if (ready && selectedPlace && instance.current && !instance.current.getBounds().contains(selectedPlace.position)) {
      instance.current.jumpTo({ center: selectedPlace.position })
    }
  }, [ready, selectedPlace])
  useEffect(() => {
    const map = instance.current
    if (!map || !ready) return
    const markers = visible.map(p=>{
      const el = document.createElement('button')
      el.type = 'button'
      el.setAttribute('aria-label',p.name)
      el.setAttribute('aria-haspopup','dialog')
      el.className = 'grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-forest'
      const dot = document.createElement('span')
      dot.style.background = markerColors[p.category]
      dot.className = 'grid size-8 place-items-center rounded-full border-2 border-white font-sans text-xs font-extrabold text-white shadow-md'
      dot.textContent = p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')
      el.append(dot)
      el.onclick = ()=>pick.current(p.id,el)
      markerButtons.current.set(p.id,el)
      return new maplibre.Marker({element:el}).setLngLat(p.position).addTo(map)
    })
    return () => { markers.forEach(m=>m.remove()); markerButtons.current.clear() }
  }, [visible, ready])
  useEffect(() => {
    markerButtons.current.forEach((button,id)=>{
      const current = id===selected
      button.setAttribute('aria-pressed',String(current))
      button.setAttribute('aria-expanded',String(id===detailsId))
      for (const token of ['ring-2','ring-forest','ring-offset-1']) button.firstElementChild?.classList.toggle(token,current)
      button.style.zIndex = current ? '1' : ''
    })
  }, [selected, detailsId, visible, ready])

  const fallbackRegion = visible.some(p=>p.imported) ? pointExtent(visible) : region
  return <div className="relative min-h-[390px] overflow-hidden bg-[#eeeeec] lg:min-h-[490px]">
    <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(to_right,#d6d6d3_1px,transparent_1px),linear-gradient(to_bottom,#d6d6d3_1px,transparent_1px)] bg-size-[32px_32px]" />
    <div ref={host} aria-label="Peta interaktif 2D titik 5 Aspek" className={`absolute inset-0 ${ready ? '' : 'invisible'}`}/>
    {!ready && visible.map(p=><button key={p.id} onClick={event=>onPick(p.id,event.currentTarget)} aria-label={p.name} aria-haspopup="dialog" aria-expanded={detailsId===p.id} aria-pressed={p.id===selected} className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{left:`${(p.position[0]-fallbackRegion.west)/(fallbackRegion.east-fallbackRegion.west)*100}%`,top:`${(fallbackRegion.north-p.position[1])/(fallbackRegion.north-fallbackRegion.south)*100}%`}}><span style={{background:markerColors[p.category]}} className={`grid size-8 place-items-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-md ${p.id===selected ? 'ring-2 ring-forest ring-offset-1' : ''}`}>{p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')}</span></button>)}
    <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-extrabold tracking-widest shadow-sm"><span className="size-2 rounded-full bg-[#39795c]"/> {ready ? 'PETA 2D' : failed ? 'PETA SKEMATIS' : 'MEMUAT PETA 2D'}</span>
    {ready && <div className="absolute right-3 top-3 grid overflow-hidden rounded-lg border border-forest/15 bg-white shadow-sm">
      {[['plus','Perbesar',()=>instance.current?.zoomIn({duration:0})],['minus','Perkecil',()=>instance.current?.zoomOut({duration:0})],['target','Atur ulang tampilan peta',()=>{if(instance.current) fit(instance.current,visible.some(p=>p.imported)?visible:places)}]].map(([icon,label,action])=><button key={String(icon)} aria-label={String(label)} onClick={action as ()=>void} className="grid size-11 place-items-center border-b border-forest/10 last:border-0 hover:bg-[#e7eee3]"><Icon name={String(icon)} size={17}/></button>)}
    </div>}
    {failed && !ready && !detailsId && <p role="status" className="absolute bottom-3 left-3 right-3 w-fit rounded bg-paper px-3 py-2 text-sm font-bold">Peta jaringan tidak tersedia. Titik tetap bisa dipilih.</p>}
    {children}
  </div>
}

function importPlaces(data: unknown): Place[] {
  type RawFeature = { properties?: Record<string,unknown>; geometry?: { type: string; coordinates: unknown } }
  const layers = (Array.isArray(data) ? data : [data]) as {features?: RawFeature[]}[]
  return layers.flatMap(layer=>layer.features || []).slice(0,100).flatMap((feature,i) => {
    const geo = feature.geometry
    if (!geo || !['Polygon','MultiPolygon'].includes(geo.type)) return []
    const polys = (geo.type==='Polygon' ? [geo.coordinates] : geo.coordinates) as Point[][][]
    if (!Array.isArray(polys)) return []
    const points = polys.flat(2)
    if (!points.length || points.some(p=>!Array.isArray(p)||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[0])>180||Math.abs(p[1])>90)) return []
    let minX=180, maxX=-180, minY=90, maxY=-90
    points.forEach(([x,y])=>{minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)})
    const position: Point = [(minX+maxX)/2,(minY+maxY)/2]
    const props = Object.fromEntries(Object.entries(feature.properties || {}).map(([key,value])=>[key.toLowerCase(),value]))
    const height = Number(props.height ?? props.tinggi ?? props['building:height'])
    const levels = Number(props.levels ?? props.lantai ?? props['building:levels'])
    const known = (Number.isFinite(height) && height>0) || (Number.isFinite(levels)&&levels>0)
    const meters = height>0 && Number.isFinite(height) ? height : levels>0 && Number.isFinite(levels) ? levels*3 : 10
    const volumes = polys.flatMap(poly=>{
      const rings = poly.filter(r=>r.length>=4).map(r=>r.slice(0,-1).map(([x,y]): Point=>[(x-position[0])*111320*Math.cos(position[1]*Math.PI/180),(position[1]-y)*110574]))
      return rings.length ? [{ rings, base:0, height:meters }] : []
    })
    if (!volumes.length) return []
    return [{id:`shp-${i}`,name:String(props.nama ?? props.name ?? `Bangunan ${i+1}`).slice(0,100), position, category:'Impor', area:'Shapefile lokal', description:known ? `Bentuk diekstrusi dari poligon dengan tinggi ${meters} m${!(height>0) ? ' (estimasi dari jumlah lantai)' : ''}.` : 'Bentuk diekstrusi dari poligon. Tinggi menggunakan asumsi 10 m karena atribut tinggi tidak tersedia.', volumes, imported:true}]
  })
}

function playPhotoMotion(frame: HTMLDivElement | null, delay: number) {
  if (!frame || typeof frame.animate !== 'function') return
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reducedMotion.matches || frame.getAnimations().some(animation=>animation.playState==='running')) return

  const animation = frame.animate([
    { transform: 'translateY(0)', easing: 'ease-in-out' },
    { transform: 'translateY(-6px)', offset: .48, easing: 'ease-in-out' },
    { transform: 'translateY(0)' },
  ], { duration: 1450, delay })
  const onPreferenceChange = () => { if (reducedMotion.matches) animation.cancel() }
  const cleanup = () => reducedMotion.removeEventListener('change', onPreferenceChange)
  reducedMotion.addEventListener('change', onPreferenceChange)
  animation.addEventListener('finish', cleanup, { once: true })
  animation.addEventListener('cancel', cleanup, { once: true })
}

function Photo({ file, alt, className = '', imageClass = '', priority = false, motionDelay, children }: GalleryPhoto & { className?: string; imageClass?: string; priority?: boolean; motionDelay?: number; children?: ReactNode }) {
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const openPreview = useContext(PhotoPreviewContext)
  useEffect(() => {
    if (motionDelay === undefined || !frame.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting && entry.intersectionRatio >= .32)) return
      playPhotoMotion(frame.current, motionDelay)
      observer.disconnect()
    }, { threshold: .32 })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [motionDelay])

  return <div ref={frame} className={`relative isolate overflow-hidden bg-forest ${className}`}>
    {failed ? <div role="img" aria-label={alt} className="absolute inset-0 -z-10 grid place-items-center bg-[radial-gradient(ellipse_at_top_right,#626262,#222_68%)] text-paper"><Icon name="pin" size={30}/></div> :
      <img src={`/images/${file}.webp`} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" onError={()=>setFailed(true)} className={`absolute inset-0 -z-10 size-full object-cover ${imageClass}`}/>}
    <button type="button" aria-haspopup="dialog" aria-label={`Lihat foto layar penuh: ${alt}`} onClick={event=>{
      event.currentTarget.focus({ preventScroll: true })
      openPreview({ file, alt })
    }} className="group/preview absolute inset-0 z-10 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset">
      <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-forest/85 text-white group-hover/preview:bg-forest sm:right-3 sm:top-3 sm:size-9"><Icon name="expand" size={16}/></span>
    </button>
    {children}
  </div>
}

function PhotoPreview({ photo, onClose }: { photo: GalleryPhoto | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const modal = dialog.current
    if (!photo || !modal) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    setFailed(false)
    if (!modal.open) modal.showModal()
    return () => { document.body.style.overflow = previousOverflow }
  }, [photo])

  return <dialog ref={dialog} aria-labelledby="photo-preview-title" onClose={onClose} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-forest text-paper backdrop:bg-forest">
    <div className="flex h-full flex-col">
      <div className="flex min-h-16 shrink-0 items-center justify-between gap-3 px-3 py-2 sm:px-6">
        <h2 id="photo-preview-title" className="text-sm font-bold">{photo?.alt ?? 'Pratinjau foto'}</h2>
        <button type="button" autoFocus aria-label="Tutup pratinjau foto" onClick={()=>dialog.current?.close()} className="grid size-11 shrink-0 place-items-center rounded-full border border-white/45 hover:bg-white/15"><Icon name="close"/></button>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center p-2 sm:p-4" onClick={event=>{if(event.target===event.currentTarget) dialog.current?.close()}}>
        {photo && (failed ? <p role="status" className="p-4 text-center font-bold">Foto tidak dapat ditampilkan.</p> : <img src={`/images/${photo.file}.webp`} alt={photo.alt} onError={()=>setFailed(true)} className="max-h-full max-w-full object-contain"/>)}
      </div>
    </div>
  </dialog>
}

function VideoStage() {
  const input = useRef<HTMLInputElement>(null)
  const [video, setVideo] = useState<{url:string; name:string} | null>(null)
  const [error, setError] = useState('')
  const [posterFailed, setPosterFailed] = useState(false)
  useEffect(() => () => { if (video) URL.revokeObjectURL(video.url) }, [video])

  function choose(file?: File) {
    if (!file) return
    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v)$/i.test(file.name)) {
      setError('Pilih berkas video, misalnya MP4 atau WebM.')
      return
    }
    setError('')
    setVideo({url:URL.createObjectURL(file),name:file.name})
  }

  return <div className={`${shell} mt-7 sm:mt-9`}>
    <input ref={input} type="file" hidden accept="video/*,.mp4,.webm,.mov,.m4v" onChange={event=>{
      choose(event.currentTarget.files?.[0])
      event.currentTarget.value = ''
    }}/>
    <div className="relative isolate grid aspect-video max-h-[680px] min-h-[235px] place-items-center overflow-hidden rounded-xl bg-forest text-paper sm:rounded-2xl">
      {video ? <video key={video.url} controls playsInline preload="metadata" src={video.url} aria-label={video.name} onError={()=>{
        setError('Video ini tidak dapat diputar di browser. Coba MP4 atau WebM.')
        setVideo(null)
      }} className="absolute inset-0 size-full object-contain" /> : <>
        {!posterFailed && <img src="/images/surabaya.webp" alt="" fetchPriority="high" onError={()=>setPosterFailed(true)} className="absolute inset-0 -z-20 size-full object-cover object-[63%_58%]"/>}
        <div className="absolute inset-0 -z-10 bg-black/25"/>
        <button type="button" onClick={()=>input.current?.click()} className="inline-flex min-h-12 items-center gap-2.5 rounded-full bg-paper px-5 text-sm font-bold text-forest hover:bg-white"><Icon name="video" size={19}/> Pilih video</button>
      </>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-x-5 border-b border-forest/15 py-1.5 text-left">
      <div className="min-w-0 py-2">
        <p className="text-sm font-bold wrap-anywhere">{video?.name ?? 'Video utama'}</p>
        <p className="mt-1 text-sm text-moss">Video lokal hanya dipratinjau di browser ini dan tidak disimpan.</p>
        {error && <p role="status" className="mt-1 text-sm font-bold text-forest">{error}</p>}
      </div>
      {video && <div className="flex flex-wrap gap-x-4">
        <button type="button" onClick={()=>input.current?.click()} className="min-h-11 text-sm font-bold underline-offset-4 hover:underline">Ganti video</button>
        <button type="button" onClick={()=>{setVideo(null);setError('')}} className="min-h-11 text-sm font-semibold text-moss underline-offset-4 hover:underline">Hapus</button>
      </div>}
    </div>
  </div>
}

function PhotoGallery() {
  const [hovered, setHovered] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const expanded = hovered ?? focused ?? 0
  return <section id="galeri" tabIndex={-1} aria-labelledby="gallery-title" className={`${shell} scroll-mt-4 pt-12 sm:pt-20`}>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 sm:mb-7">
      <div>
        <SectionTag>Galeri / Surabaya</SectionTag>
        <h2 id="gallery-title" className="mt-3 text-[clamp(38px,6vw,80px)] leading-[.98] font-bold tracking-[-.067em]">Potret kota.</h2>
      </div>
      <p className="text-sm leading-relaxed font-medium text-moss"><span className="hidden lg:inline">Sorot untuk melebarkan panel. </span>Pilih foto untuk melihatnya dalam layar penuh.</p>
    </div>
    <div onPointerLeave={()=>setHovered(null)} className="grid grid-cols-2 gap-2 sm:gap-3 lg:flex lg:h-[clamp(320px,36vw,500px)]">
      {photoStrip.map((photo,i)=>{
        const isExpanded = i===expanded
        return <figure key={photo.file} onPointerEnter={event=>{if(event.pointerType==='mouse') setHovered(i)}} onFocus={()=>setFocused(i)} onBlur={()=>setFocused(null)} className={`min-w-0 lg:basis-0 motion-safe:lg:transition-[flex-grow] motion-safe:lg:duration-500 motion-safe:lg:ease-out ${isExpanded ? 'lg:grow-[4.8]' : 'lg:grow'} ${photo.wide ? 'col-span-2' : ''}`}>
          <Photo file={photo.file} alt={photo.alt} motionDelay={'delay' in photo ? photo.delay : undefined} className={`rounded-lg lg:h-full lg:aspect-auto ${photo.wide ? 'aspect-video' : 'aspect-[1.15]'}`}>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-linear-to-t from-black/90 to-transparent px-3 pb-3 pt-9 text-paper">
              <span className="text-xs font-bold tracking-widest tabular-nums">{String(i+1).padStart(2,'0')}</span>
              <span className={`mt-1 block text-sm leading-tight font-semibold ${isExpanded ? '' : 'lg:hidden'}`}>{photo.label}</span>
            </div>
          </Photo>
          <figcaption className="sr-only">{photo.label}</figcaption>
        </figure>
      })}
    </div>
  </section>
}

function TopBar() {
  const [menu,setMenu] = useState(false)
  const [overContent,setOverContent] = useState(false)
  const [hidden,setHidden] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const nav = [['Beranda','#beranda'], ['Galeri','#galeri'], ['Peta Interaktif','#peta'], ['Landmark','#landmark']]

  useEffect(() => {
    let previous = Math.max(0, window.scrollY)
    let direction = 0
    let travel = 0
    let frame: number | null = null
    setOverContent(previous > 16)

    function update() {
      frame = null
      const current = Math.max(0, window.scrollY)
      const delta = current - previous
      previous = current
      setOverContent(current > 16)
      if (current <= 16) {
        setHidden(false)
        travel = 0
        direction = 0
      } else if (delta) {
        const next = Math.sign(delta)
        travel = next === direction ? travel + Math.abs(delta) : Math.abs(delta)
        direction = next
        if (next < 0 && travel >= 10) setHidden(false)
        if (next > 0 && current > 75 && travel >= 14) setHidden(true)
      }
    }
    function queueUpdate() {
      if (frame === null) frame = window.requestAnimationFrame(update)
    }
    window.addEventListener('scroll', queueUpdate, { passive: true })
    return () => {
      window.removeEventListener('scroll', queueUpdate)
      if (frame !== null) window.cancelAnimationFrame(frame)
    }
  }, [])

  return <header onKeyDown={event=>{
    if (event.key==='Escape' && menu) {
      setMenu(false)
      menuButton.current?.focus()
    }
  }} className={`sticky top-0 z-50 motion-safe:transition-[translate,background-color,box-shadow] motion-safe:duration-300 motion-safe:ease-out ${overContent || menu ? 'bg-paper/90 shadow-[0_1px_0_rgba(34,34,34,.12)] backdrop-blur-md' : 'bg-transparent'} ${hidden && !menu ? 'pointer-events-none -translate-y-[calc(100%+2px)] has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:translate-y-0' : 'translate-y-0'}`}>
    <div className={`${shell} flex min-h-[var(--top-bar-height)] items-center justify-between gap-5`}>
      <Brand />
      <nav aria-label="Navigasi utama" className="hidden items-center gap-5 md:flex lg:gap-9">{nav.map(([label,href])=><a key={href} href={href} className="inline-flex min-h-11 items-center text-sm font-semibold underline-offset-4 hover:underline">{label}</a>)}</nav>
      <a href="#peta" className="hidden min-h-11 items-center gap-2 text-sm font-extrabold underline decoration-forest/40 underline-offset-6 hover:decoration-forest md:inline-flex">Jelajahi Kota <Icon name="diagonal" size={17}/></a>
      <button ref={menuButton} aria-expanded={menu} aria-controls="nav-mobile" aria-label={menu?'Tutup menu':'Buka menu'} onClick={()=>setMenu(!menu)} className="grid size-11 place-items-center md:hidden"><Icon name={menu?'close':'menu'}/></button>
    </div>
    <nav id="nav-mobile" aria-label="Navigasi seluler" className={`${shell} absolute inset-x-0 top-full border-b border-forest/15 bg-paper/95 py-3 shadow-md backdrop-blur-md ${menu ? 'grid md:hidden' : 'hidden'}`}>{nav.map(([label,href])=><a key={href} href={href} onClick={()=>setMenu(false)} className="flex min-h-11 items-center font-extrabold">{label}</a>)}</nav>
  </header>
}

export default function App() {
  const [filter,setFilter] = useState<Filter>('Semua')
  const [selected,setSelected] = useState(places[0].id)
  const [imported,setImported] = useState<Place[]>([])
  const [status,setStatus] = useState('')
  const [loading,setLoading] = useState(false)
  const [preview, setPreview] = useState<GalleryPhoto | null>(null)
  const [detailsId, setDetailsId] = useState<string | null>(null)
  const [angle, setAngle] = useState(35)
  const landmarkTrigger = useRef<HTMLButtonElement | null>(null)
  const upload = useRef<HTMLInputElement>(null)
  const visible = useMemo(()=>[...places,...imported].filter(p=>filter==='Semua' || p.category===filter),[filter,imported])
  const active = visible.find(p=>p.id===selected) ?? visible[0]
  const detailedPlace = visible.find(place=>place.id===detailsId)

  function selectLandmark(id: string) {
    setSelected(id)
    setAngle(35)
    setDetailsId(null)
  }

  async function loadFile(file?: File) {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.zip') || file.size > 15*1024*1024) {
      setStatus('Pilih file shapefile dalam ZIP berukuran maksimal 15 MB.')
      return
    }
    setLoading(true)
    setStatus('Membaca shapefile…')
    try {
      const results = importPlaces(await shp(await file.arrayBuffer()))
      if (!results.length) throw new Error('no polygons')
      setImported(results)
      selectLandmark(results[0].id)
      setFilter('Impor')
      setStatus(`${results.length} bangunan dimuat untuk sesi ini (maks. 100 fitur pertama).`)
    } catch {
      setStatus('ZIP belum terbaca. Pastikan berisi .shp, .dbf, dan .prj yang sesuai serta geometri poligon.')
    } finally {
      setLoading(false)
    }
  }

  return <PhotoPreviewContext.Provider value={setPreview}><div id="beranda" tabIndex={-1}>
    <TopBar />

    <main>
      <section aria-labelledby="hero-title" className="pt-8 text-center sm:pt-11">
        <div className="mx-auto px-5">
          <p className="flex items-center justify-center gap-2 px-5 text-sm font-semibold tracking-[.15em] uppercase"><span className="h-px w-5 bg-flame"/> Jawa Timur, Indonesia <span className="h-px w-5 bg-flame"/></p>
          <h1 id="hero-title" className="mt-3 px-2 text-[clamp(53px,13vw,142px)] leading-[.93] font-extrabold tracking-[-.085em]">Surabaya.</h1>
          <p className="mt-3 text-[clamp(20px,3vw,38px)] leading-tight font-semibold tracking-[-.04em]">Kota Pahlawan, Kota Cerita.</p>
        </div>
        <VideoStage />
      </section>

      <PhotoGallery />

      <section aria-labelledby="map-title" className="pb-15 pt-14 sm:pb-19 sm:pt-[74px]">
        <div id="peta" tabIndex={-1} className={`${shell} flex scroll-mt-4 flex-wrap items-end justify-between gap-5`}>
          <div>
            <SectionTag>5 Aspek / Peta interaktif</SectionTag>
            <h2 id="map-title" className="mt-3 text-[clamp(38px,6vw,80px)] leading-[.98] font-bold tracking-[-.067em]">Peta Titik 5 Aspek.</h2>
            <p className="mt-3 max-w-[550px] text-[15px] leading-relaxed font-semibold text-moss sm:text-base">Klik titik untuk melihat nama, kategori, dan koordinat dari shapefile.</p>
          </div>
          <div>
            <input type="file" hidden ref={upload} accept=".zip,application/zip" onChange={e=>{void loadFile(e.target.files?.[0]);e.currentTarget.value=''}}/>
            <button type="button" disabled={loading} onClick={()=>upload.current?.click()} className="inline-flex min-h-11 items-center gap-2.5 text-sm font-extrabold underline decoration-forest/40 underline-offset-6 hover:decoration-forest disabled:cursor-wait"><Icon name="upload" size={17}/> Impor ZIP SHP</button>
          </div>
        </div>
        {status && <div className={shell}><p role="status" className="mt-4 border-l-2 border-forest/40 py-2 pl-3 text-sm font-bold">{status}</p></div>}
        <div className={`${shell} mt-6 flex flex-wrap items-center gap-x-4 gap-y-1`} aria-label="Filter landmark">
          {[...filters,...(imported.length ? ['Impor' as const] : [])].map(f=><button type="button" key={f} onClick={()=>{setFilter(f);setDetailsId(null);setAngle(35)}} aria-pressed={filter===f} className={`min-h-11 border-b-2 px-1 text-sm font-bold ${filter===f ? 'border-forest text-forest' : 'border-transparent text-moss hover:text-forest hover:underline'}`}>{f}</button>)}
          <span className="ml-auto py-2 text-sm font-extrabold text-moss">{visible.length} titik</span>
        </div>
        <div className="mt-4 grid border-y border-forest/20 lg:grid-cols-[minmax(0,1fr)_minmax(340px,28vw)]">
          <MapView visible={visible} selected={active?.id ?? ''} detailsId={detailedPlace?.id} onPick={(id,trigger)=>{
            landmarkTrigger.current = trigger
            if (id !== active?.id) setAngle(35)
            setSelected(id)
            setDetailsId(id)
          }}>
            {detailedPlace && <LandmarkPopup place={detailedPlace} angle={angle} onRotate={setAngle} onClose={()=>{
              setDetailsId(null)
              landmarkTrigger.current?.focus({ preventScroll: true })
            }}/>}
          </MapView>
          <aside aria-label="Pratinjau titik terpilih" className="flex min-w-0 flex-col border-t border-forest/15 lg:border-t-0 lg:border-l">
            {active && (active.volumes.length ? <Model place={active} angle={angle}/> : <PointPreview place={active}/>)}
          </aside>
        </div>
        <details className={`${shell} mt-3`}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-extrabold">Panduan impor shapefile</summary>
          <p className="pb-4 text-sm leading-relaxed font-semibold text-moss">Unggah ZIP hingga 15 MB berisi file poligon <strong>.shp</strong>, <strong>.dbf</strong>, dan <strong>.prj</strong> dengan nama dasar yang sama. Jika tidak ada .prj, koordinat harus WGS84. Atribut <strong>height</strong> atau <strong>tinggi</strong> dibaca sebagai meter; tanpa tinggi, model memakai jumlah lantai × 3 m atau asumsi 10 m. Berkas diproses di browser dan tidak disimpan setelah halaman dimuat ulang.</p>
        </details>
      </section>

      <section aria-labelledby="landmark-title">
        <div className={`${shell} py-15 sm:py-20`}>
          <div id="landmark" tabIndex={-1} className="scroll-mt-4">
            <SectionTag>Galeri / Ikon kota</SectionTag>
            <h2 id="landmark-title" className="mt-3 text-[clamp(38px,6vw,80px)] leading-none font-bold tracking-[-.067em]">Landmark Pilihan.</h2>
            <p className="mt-2 text-base leading-relaxed font-semibold text-moss">Tiga sudut kota, tiga cerita yang berbeda.</p>
          </div>
          <div className="mt-7 grid gap-x-6 gap-y-9 md:grid-cols-3 lg:gap-x-10">
            {galleryLandmarks.map((p,i)=><article key={p.name} className={`min-w-0 self-start ${i===1 ? 'md:mt-12' : i===2 ? 'md:mt-5' : ''}`}>
              <Photo file={`landmark-${i}`} alt={`Ilustrasi ${p.name}`} className={i===0 ? 'aspect-[1.08]' : 'aspect-[1.28]'}/>
              <div className="border-b border-forest/20 pb-4 pt-3">
                <p className="text-sm font-semibold text-moss">{p.area} / {p.category}</p><h3 className="mt-1 text-[clamp(23px,2.5vw,34px)] leading-tight font-bold tracking-tight">{p.name}</h3><p className="mt-2 text-sm leading-relaxed font-medium text-moss">{p.description}</p>
              </div>
            </article>)}
          </div>
        </div>
      </section>
    </main>
    <footer className="border-t border-forest/20 bg-paper text-forest">
      <div className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-9`}>
        <Brand />
        <p className="text-sm font-medium text-moss">Portofolio Kota Surabaya · Gambar dan model contoh bersifat ilustratif</p>
        <a href="#beranda" className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold hover:underline">Kembali ke atas <Icon name="diagonal" size={17}/></a>
      </div>
    </footer>
    <PhotoPreview photo={preview} onClose={()=>setPreview(null)} />
  </div></PhotoPreviewContext.Provider>
}
