import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as maplibre from 'maplibre-gl'
import type { Map as LibreMap } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import shp from 'shpjs'

type Point = [number, number]
type Volume = { rings: Point[][]; base: number; height: number; tip?: Point }
type Category = 'Sejarah' | 'Arsitektur' | 'Infrastruktur' | 'Impor'
type Place = { id: string; name: string; category: Category; area: string; position: Point; description: string; image?: number; volumes: Volume[]; imported?: boolean }

const rectangle = (x: number, y: number, w: number, d: number): Point[] => [[x-w/2,y-d/2],[x+w/2,y-d/2],[x+w/2,y+d/2],[x-w/2,y+d/2]]
const box = (x: number, y: number, w: number, d: number, height: number, base = 0, tip?: Point): Volume => ({ rings: [rectangle(x,y,w,d)], height, base, tip })
const places: Place[] = [
  { id: 'tugu', name: 'Tugu Pahlawan', category: 'Sejarah', area: 'Bubutan', position: [112.7379,-7.2457], description: 'Monumen ikonik yang mengenang perjuangan rakyat Surabaya dalam peristiwa 10 November 1945.', image: 0, volumes: [box(0,0,30,30,2),box(0,0,21,21,4,2),box(0,0,11,11,7,4),box(0,0,6,6,29,7),box(0,0,6,6,41,29,[0,0])] },
  { id: 'sampoerna', name: 'House of Sampoerna', category: 'Arsitektur', area: 'Krembangan', position: [112.7321,-7.2309], description: 'Bangunan berarsitektur kolonial yang menjadi bagian dari lanskap bersejarah Surabaya Utara.', image: 1, volumes: [box(0,0,45,26,10),box(0,0,45,26,19,10,[0,0]),box(0,-15,20,8,9),...[-7,-2,2,7].map(x=>box(x,-20,1.6,1.6,8))] },
  { id: 'suramadu', name: 'Jembatan Suramadu', category: 'Infrastruktur', area: 'Kenjeran', position: [112.7808,-7.1925], description: 'Bentang ikonik di atas Selat Madura yang menghubungkan Surabaya dengan Pulau Madura.', image: 2, volumes: [box(0,0,104,9,10,7), ...[-24,24].flatMap(x => [box(x,-5,5,4,31),box(x,5,5,4,31),box(x,0,5,10,31,28)])] },
  { id: 'balai', name: 'Balai Kota Surabaya', category: 'Arsitektur', area: 'Genteng', position: [112.7432,-7.2591], description: 'Pusat pemerintahan kota dengan fasad simetris dan halaman luas di kawasan pusat Surabaya.', volumes: [box(0,0,52,23,13),box(0,0,25,23,21,13,[0,0]),box(0,-12,19,7,11)] },
  { id: 'pemuda', name: 'Balai Pemuda', category: 'Sejarah', area: 'Genteng', position: [112.7463,-7.2654], description: 'Bangunan cagar budaya yang kini menjadi ruang seni, pameran, dan kegiatan publik.', volumes: [box(0,0,37,24,9),box(0,0,37,24,16,9,[0,0]),box(13,-10,10,10,18),box(13,-10,10,10,23,18,[13,-10])] },
  { id: 'suroboyo', name: 'Patung Suro dan Boyo', category: 'Sejarah', area: 'Wonokromo', position: [112.7378,-7.2952], description: 'Patung yang mengabadikan legenda ikan sura dan buaya, dua figur di balik identitas kota.', volumes: [box(0,0,20,20,3),box(0,0,12,12,5,3),box(-2,-2,4,4,13,5,[2,1]),box(3,2,4,4,15,5,[-2,0])] },
]
const filters = ['Semua', 'Sejarah', 'Arsitektur', 'Infrastruktur'] as const
type Filter = (typeof filters)[number] | 'Impor'
const markerColors: Record<Category,string> = { Sejarah: '#df622f', Arsitektur: '#2d6952', Infrastruktur: '#295f82', Impor: '#70499b' }
const region = { west: 112.675, east: 112.84, north: -7.167, south: -7.32 }
const shell = 'mx-auto w-full max-w-[1440px] px-5 sm:px-10 lg:px-[72px]'
const snapshots = [
  { file: 'editorial-0', label: 'Kota Lama', alt: 'Pesepeda melintas di depan bangunan kolonial Kota Lama', position: 'left-[3.5%] top-[11%] xl:left-[4.5%]' },
  { file: 'editorial-1', label: 'Dapur Surabaya', alt: 'Pedagang menyajikan semangkuk rawon di pasar', position: 'right-[3.5%] top-[15%] xl:right-[4.5%]' },
  { file: 'editorial-2', label: 'Mangrove Wonorejo', alt: 'Jalur kayu di tengah hutan mangrove Wonorejo', position: 'left-[6%] top-[57%] xl:left-[7.5%]' },
  { file: 'editorial-3', label: 'Pesisir Kenjeran', alt: 'Perahu nelayan Kenjeran saat matahari terbenam', position: 'right-[5%] top-[63%] xl:right-[6.5%]' },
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
    <svg aria-hidden="true" width="42" height="42" viewBox="0 0 42 42" fill="none"><rect width="42" height="42" rx="9" fill="currentColor"/><path d="M10 29h22M13 26h16M17 26l2-13 2-5 2 5 2 13M8 34c3-2 5-2 8 0s5 2 8 0 5-2 10 0" stroke="#f8f7ef" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/><circle cx="29.5" cy="12" r="2" fill="#fa783e"/></svg>
    <span className="flex flex-col"><span className="font-display text-[26px] leading-[.84] font-extrabold tracking-[.035em]">SURABAYA<span className="text-[#c64b20]">.</span></span><span className="mt-1 text-[12px] leading-none font-extrabold tracking-[.16em]">CITY PORTFOLIO</span></span>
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
        const d = v.tip ? [project(a,v.base),project(b,v.base),project(v.tip,v.height)] : [project(a,v.base),project(b,v.base),project(b,v.height),project(a,v.height)]
        return { path: path(d), depth: (ay+by)/2+i*.001, color: bx > ax ? '#659584' : '#3c6656' }
      }))
      return [{ height:v.height, base:v.base, sides, top: v.tip ? '' : top }]
    }).sort((a,b)=>a.base-b.base)
    return faces
  }, [angle,place])
  return <div className="relative min-h-[300px] flex-1 overflow-hidden bg-[#e6eee3] bg-[radial-gradient(circle,#95ad9b_1px,transparent_1px)] bg-size-[14px_14px] lg:min-h-0">
      <svg viewBox="0 0 300 214" className="absolute inset-0 size-full" role="img" aria-label={`Pratinjau tiga dimensi ${place.name}`}>
        <path d="m33 141 117-52 117 52-117 52Z" fill="#d1e0d0" stroke="#a5bbab"/><path d="M91 115l117 52m0-52L91 167M62 128l117 52M238 128l-117 52M121 102l117 52m-59-52L62 154" stroke="#b2c8b7"/>
        {geometry.map((item,i) => <g key={i} stroke="#25473a" strokeWidth=".65" strokeLinejoin="round">
          {item.sides.sort((a,b)=>a.depth-b.depth).map((f,j)=><path key={j} d={f.path} fill={f.color}/>)}
          {item.top && <path d={item.top} fill="#a5c6a9" fillRule="evenodd"/>}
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
    <h3 id="landmark-popup-title" className="mt-1 break-words pr-10 font-display text-3xl leading-none font-extrabold">{place.name}</h3>
    <p className="mt-2 text-sm leading-relaxed font-semibold text-moss">{place.description}</p>
    <p className="mt-2 text-xs font-extrabold tracking-wider uppercase">{place.imported ? 'Model shapefile' : 'Model ilustratif'}</p>
    <div className="mt-2 flex items-center gap-2 border-t border-forest/15">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-sm font-bold">Rotasi 3D <input className="h-11 min-w-0 flex-1 cursor-ew-resize accent-forest" type="range" min="0" max="359" value={angle} onChange={event=>onRotate(+event.target.value)} aria-valuetext={`${angle} derajat`}/></label>
      <button type="button" onClick={()=>onRotate(35)} aria-label="Reset rotasi" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-forest/10"><Icon name="rotate" size={16}/></button>
    </div>
  </div>
}

function MapBackdrop() {
  return <svg aria-hidden="true" className="size-full" viewBox="0 0 780 506" preserveAspectRatio="none">
    <defs><pattern id="street-pattern" width="52" height="53" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><path d="M0 2h52M2 0v53M0 26h52M29 2v25M39 26v27" stroke="#fffdf5" strokeWidth="2" fill="none"/></pattern></defs>
    <path fill="#a8cbd5" d="M0 0h780v506H0z"/>
    <path fill="#ece9dd" d="M0 0h403l14 35-35 17 8 24 54 15 74 64 68 10 50 36 52 27 45 53 47 13v212H0z"/>
    <path fill="url(#street-pattern)" d="M0 0h403l14 35-35 17 8 24 54 15 74 64 68 10 50 36 52 27 45 53 47 13v212H0z"/>
    <path fill="#c9dbbf" d="m579 205 38 8 45 40 26 20 20 45-49-4-37-25-37-42Zm-485 76 46-10 38 42-16 24-74-12Zm455 90 60 6 21 32-40 41-55-16Z"/>
    <path d="M275 506c6-64 51-94 79-144 18-32 30-73 54-110 20-31-1-85 25-166M780 447c-110 1-197-25-279-83s-88-80-155-90-160-54-346-41M3 455c115-62 213-15 311-87s141-203 190-214" stroke="#fffdf5" strokeWidth="6" fill="none"/>
    <path d="M182 506c8-72 76-111 81-151s-28-65 12-106 84-21 92-55-1-50 16-68M600 131l64-131" stroke="#a8cbd5" strokeWidth="4" fill="none"/>
    <path d="M587 169 638 45" stroke="#fff5e6" strokeWidth="3"/>
    <text x="530" y="68" fontSize="16" fill="#335e6c" fontFamily="Manrope">Selat Madura</text>
    <text x="281" y="336" fontSize="17" fill="#496056" fontFamily="Manrope">Surabaya</text>
  </svg>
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
      map = new maplibre.Map({ container: host.current, style: 'https://tiles.openfreemap.org/styles/positron', center: [112.751,-7.247], zoom: 11.4, pitch: 0, bearing: 0, dragRotate: false, pitchWithRotate: false, touchPitch: false, maxPitch: 0, scrollZoom: false, attributionControl: { compact: true } })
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

  const fallbackRegion = visible.some(p=>p.imported) ? (() => {
    const xs = visible.map(p=>p.position[0]), ys = visible.map(p=>p.position[1])
    const dx = Math.max(.001,(Math.max(...xs)-Math.min(...xs))*.18), dy = Math.max(.001,(Math.max(...ys)-Math.min(...ys))*.18)
    return { west:Math.min(...xs)-dx, east:Math.max(...xs)+dx, south:Math.min(...ys)-dy, north:Math.max(...ys)+dy }
  })() : region
  return <div className="relative min-h-[390px] overflow-hidden bg-[#e9ebdf] lg:min-h-[490px]">
    <div className="absolute inset-0"><MapBackdrop /></div>
    <div ref={host} aria-label="Peta interaktif 2D Surabaya" className={`absolute inset-0 ${ready ? '' : 'invisible'}`}/>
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

function playPhotoMotion(frame: HTMLDivElement | null) {
  if (!frame || typeof frame.animate !== 'function') return
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  if (reducedMotion.matches || frame.getAnimations().some(animation=>animation.playState==='running')) return

  const animation = frame.animate([
    { transform: 'translateY(0)', easing: 'ease-in-out' },
    { transform: 'translateY(-6px)', offset: .48, easing: 'ease-in-out' },
    { transform: 'translateY(0)' },
  ], { duration: 1450 })
  const onPreferenceChange = () => { if (reducedMotion.matches) animation.cancel() }
  const cleanup = () => reducedMotion.removeEventListener('change', onPreferenceChange)
  reducedMotion.addEventListener('change', onPreferenceChange)
  animation.addEventListener('finish', cleanup, { once: true })
  animation.addEventListener('cancel', cleanup, { once: true })
}

function Photo({ file, alt, className = '', imageClass = '', priority = false, children }: GalleryPhoto & { className?: string; imageClass?: string; priority?: boolean; children?: ReactNode }) {
  const [failed, setFailed] = useState(false)
  const frame = useRef<HTMLDivElement>(null)
  const openPreview = useContext(PhotoPreviewContext)
  useEffect(() => {
    if (!frame.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries=>{
      if (!entries.some(entry=>entry.isIntersecting && entry.intersectionRatio >= .32)) return
      playPhotoMotion(frame.current)
      observer.disconnect()
    }, { threshold: .32 })
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  return <div ref={frame} onPointerEnter={event=>{if (event.pointerType==='mouse') playPhotoMotion(frame.current)}} className={`relative isolate overflow-hidden bg-[#29493b] ${className}`}>
    {failed ? <div role="img" aria-label={alt} className="absolute inset-0 -z-10 grid place-items-center bg-[radial-gradient(ellipse_at_top_right,#71836b,#29493b_68%)] text-paper"><Icon name="pin" size={30}/></div> :
      <img src={`/images/${file}.webp`} alt={alt} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} decoding="async" onError={()=>setFailed(true)} className={`absolute inset-0 -z-10 size-full object-cover ${imageClass}`}/>}
    <button type="button" aria-haspopup="dialog" aria-label={`Lihat foto layar penuh: ${alt}`} onClick={event=>{
      event.currentTarget.focus({ preventScroll: true })
      openPreview({ file, alt })
    }} className="group/preview absolute inset-0 z-10 cursor-zoom-in focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-inset">
      <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-[#101e18]/85 text-white group-hover/preview:bg-[#101e18] sm:right-3 sm:top-3 sm:size-9"><Icon name="expand" size={16}/></span>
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

  return <dialog ref={dialog} aria-labelledby="photo-preview-title" onClose={onClose} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-[#101712] text-paper backdrop:bg-[#101712]">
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

function Panorama({ id, file, alt, location, number, title }: { id?: string; file: string; alt: string; location: string; number: string; title: string }) {
  return <figure id={id} tabIndex={id ? -1 : undefined}>
    <Photo file={file} alt={alt} className="aspect-video w-full" />
    <figcaption className={`${shell} flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 border-b border-forest/20 py-4 sm:py-5`}>
      <p className="font-editorial text-[clamp(28px,3.8vw,48px)] leading-none font-semibold">{title}</p>
      <p className="py-1 text-sm font-extrabold tracking-[.09em] uppercase"><span className="mr-2 text-[#a83818]">/ {number}</span>{location}</p>
    </figcaption>
  </figure>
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
  }} className={`sticky top-0 z-50 motion-safe:transition-[translate,background-color,box-shadow] motion-safe:duration-300 motion-safe:ease-out ${overContent || menu ? 'bg-paper/85 shadow-[0_1px_0_rgba(20,46,36,.12)] backdrop-blur-md' : 'bg-transparent'} ${hidden && !menu ? 'pointer-events-none -translate-y-[calc(100%+2px)] has-[:focus-visible]:pointer-events-auto has-[:focus-visible]:translate-y-0' : 'translate-y-0'}`}>
    <div className={`${shell} flex min-h-[var(--top-bar-height)] items-center justify-between gap-5`}>
      <Brand />
      <nav aria-label="Navigasi utama" className="hidden items-center gap-5 md:flex lg:gap-9">{nav.map(([label,href])=><a key={href} href={href} className="inline-flex min-h-11 items-center text-sm font-extrabold hover:text-[#ab3b16]">{label}</a>)}</nav>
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
      <section aria-labelledby="hero-title" className="relative mx-auto max-w-[1680px] pb-9 pt-10 text-center sm:pb-12 sm:pt-12 lg:pt-[52px]">
        <div className="mx-auto lg:w-[60%]">
          <p className="flex items-center justify-center gap-2 px-5 text-sm font-extrabold tracking-[.15em] uppercase"><span className="h-px w-5 bg-[#aa4222]"/> Jawa Timur, Indonesia <span className="h-px w-5 bg-[#aa4222]"/></p>
          <h1 id="hero-title" className="px-2 font-editorial text-[clamp(70px,17vw,148px)] leading-[.92] font-semibold tracking-[-.07em] lg:text-[clamp(122px,11.2vw,180px)]">Surabaya<span className="text-[#b04828]">.</span></h1>
          <Photo file="surabaya" alt="Ilustrasi panorama Surabaya dengan Tugu Pahlawan dan cakrawala saat senja" priority className="mt-2 h-[clamp(265px,53vw,390px)] lg:h-[clamp(320px,28vw,470px)] lg:rounded-[22px]" imageClass="object-[64%_57%]">
            <div className="absolute inset-0 bg-[linear-gradient(0deg,#0d2017bf,transparent_54%)]"/>
            <div className="pointer-events-none absolute inset-x-0 bottom-5 z-20 flex items-center justify-between gap-3 px-5 text-white sm:px-7">
              <span className="hidden text-sm font-extrabold tracking-[.1em] sm:inline">07°15′ S &nbsp; 112°45′ E</span>
              <a href="#galeri" className="pointer-events-auto mx-auto inline-flex min-h-11 items-center gap-3 rounded-full bg-paper px-4 text-sm font-extrabold text-forest hover:bg-white sm:mx-0">Lihat galeri <Icon name="down" size={16}/></a>
            </div>
          </Photo>
          <p className="mx-auto mt-2 px-4 font-editorial text-[clamp(42px,8vw,75px)] leading-[.9] font-medium tracking-[-.045em] italic lg:text-[clamp(52px,5.7vw,94px)]">Kota Pahlawan, Kota Cerita.</p>
          <p className="mx-auto mt-4 max-w-[480px] px-5 text-sm leading-relaxed font-semibold text-moss sm:text-base">Dari jalan-jalan Kota Lama hingga perahu di pesisir, lihat Surabaya dari berbagai sudut.</p>
        </div>
        <div className="mx-auto mt-7 grid max-w-[650px] grid-cols-4 gap-2 px-4 text-left sm:gap-4 lg:contents">
          {snapshots.map(photo=><figure key={photo.file} className={`min-w-0 lg:absolute lg:w-[12%] ${photo.position}`}>
            <Photo file={photo.file} alt={photo.alt} className="aspect-[.9] rounded-md sm:rounded-[12px]" />
            <figcaption className="hidden pt-2 text-sm leading-tight font-bold text-moss sm:block">{photo.label}</figcaption>
          </figure>)}
        </div>
      </section>

      <Panorama id="galeri" number="01" file="kota-lama" alt="Ilustrasi jalan pejalan kaki dengan bangunan kolonial dan pohon palem di Kota Lama Surabaya" location="Kota Lama, Surabaya Utara" title="Menyusuri Kota Lama" />

      <section aria-labelledby="map-title" className="pb-15 pt-14 sm:pb-19 sm:pt-[74px]">
        <div id="peta" tabIndex={-1} className={`${shell} flex scroll-mt-4 flex-wrap items-end justify-between gap-5`}>
          <div>
            <SectionTag>Atlas Kota / Peta interaktif</SectionTag>
            <h2 id="map-title" className="mt-2 font-display text-[clamp(48px,7vw,90px)] leading-[.93] font-extrabold tracking-[-.025em] uppercase">Jelajahi Surabaya<span className="text-[#c64b20]">.</span></h2>
            <p className="mt-3 max-w-[550px] text-[15px] leading-relaxed font-semibold text-moss sm:text-base">Klik titik di peta untuk membuka detail tempat dan memutar model 3D-nya.</p>
          </div>
          <div>
            <input type="file" hidden ref={upload} accept=".zip,application/zip" onChange={e=>{void loadFile(e.target.files?.[0]);e.currentTarget.value=''}}/>
            <button type="button" disabled={loading} onClick={()=>upload.current?.click()} className="inline-flex min-h-11 items-center gap-2.5 text-sm font-extrabold underline decoration-forest/40 underline-offset-6 hover:decoration-forest disabled:cursor-wait"><Icon name="upload" size={17}/> Impor ZIP SHP</button>
          </div>
        </div>
        {status && <div className={shell}><p role="status" className="mt-4 border-l-2 border-forest/40 py-2 pl-3 text-sm font-bold">{status}</p></div>}
        <div className={`${shell} mt-6 flex flex-wrap items-center gap-x-4 gap-y-1`} aria-label="Filter landmark">
          {[...filters,...(imported.length ? ['Impor' as const] : [])].map(f=><button type="button" key={f} onClick={()=>{setFilter(f);setDetailsId(null);setAngle(35)}} aria-pressed={filter===f} className={`min-h-11 border-b-2 px-1 text-sm font-extrabold ${filter===f ? 'border-[#b04828] text-forest' : 'border-transparent text-moss hover:text-forest hover:underline'}`}>{f}</button>)}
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
          <aside aria-label="Pratinjau model 3D" className="flex min-w-0 flex-col border-t border-forest/15 lg:border-t-0 lg:border-l">
            {active && <Model place={active} angle={angle}/>}
          </aside>
        </div>
        <details className={`${shell} mt-3`}>
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-extrabold">Panduan impor shapefile</summary>
          <p className="pb-4 text-sm leading-relaxed font-semibold text-moss">Unggah ZIP hingga 15 MB berisi file poligon <strong>.shp</strong>, <strong>.dbf</strong>, dan <strong>.prj</strong> dengan nama dasar yang sama. Jika tidak ada .prj, koordinat harus WGS84. Atribut <strong>height</strong> atau <strong>tinggi</strong> dibaca sebagai meter; tanpa tinggi, model memakai jumlah lantai × 3 m atau asumsi 10 m. Berkas diproses di browser dan tidak disimpan setelah halaman dimuat ulang.</p>
        </details>
      </section>

      <Panorama number="02" file="kenjeran" alt="Ilustrasi perahu kayu di pesisir Kenjeran dengan Jembatan Suramadu di kejauhan saat fajar" location="Kenjeran, Surabaya Timur" title="Pagi di tepi Selat Madura" />

      <section aria-labelledby="landmark-title">
        <div className={`${shell} py-15 sm:py-20`}>
          <div id="landmark" tabIndex={-1} className="scroll-mt-4">
            <SectionTag>Galeri / Ikon kota</SectionTag>
            <h2 id="landmark-title" className="mt-2 font-display text-[clamp(48px,7vw,88px)] leading-none font-extrabold tracking-[-.025em] uppercase">Landmark Pilihan<span className="text-[#c64b20]">.</span></h2>
            <p className="mt-2 text-base leading-relaxed font-semibold text-moss">Tiga sudut kota, tiga cerita yang berbeda.</p>
          </div>
          <div className="mt-7 grid gap-x-6 gap-y-9 md:grid-cols-3 lg:gap-x-10">
            {places.filter(p=>p.image!==undefined).map((p,i)=><article key={p.id} className={`min-w-0 self-start ${i===1 ? 'md:mt-12' : i===2 ? 'md:mt-5' : ''}`}>
              <Photo file={`landmark-${p.image}`} alt={`Ilustrasi ${p.name}`} className={i===0 ? 'aspect-[1.08]' : 'aspect-[1.28]'}/>
              <a href="#peta" aria-label={`${p.name}, lihat di peta`} onClick={()=>{setFilter('Semua');selectLandmark(p.id)}} className="group flex items-start justify-between gap-3 border-b border-forest/20 pb-4 pt-3">
                <div><p className="text-sm font-extrabold text-moss">{p.area} / {p.category}</p><h3 className="mt-1 font-editorial text-4xl leading-[.95] font-bold group-hover:underline">{p.name}</h3><p className="mt-2 text-sm leading-relaxed font-semibold text-moss">{p.description}</p></div>
                <span className="grid size-11 shrink-0 place-items-center"><Icon name="diagonal" size={19}/></span>
              </a>
            </article>)}
          </div>
        </div>
      </section>
    </main>
    <footer className="bg-forest text-paper">
      <div className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-9`}>
        <Brand />
        <p className="text-sm font-semibold text-[#e1e9df]">Portofolio Kota Surabaya · Gambar dan model contoh bersifat ilustratif</p>
        <a href="#beranda" className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold hover:underline">Kembali ke atas <Icon name="diagonal" size={17}/></a>
      </div>
    </footer>
    <PhotoPreview photo={preview} onClose={()=>setPreview(null)} />
  </div></PhotoPreviewContext.Provider>
}
