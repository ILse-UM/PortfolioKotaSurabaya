import { useEffect, useMemo, useRef, useState } from 'react'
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

function Model({ place }: { place: Place }) {
  const [angle, setAngle] = useState(35)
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
  return <div className="overflow-hidden rounded-xl border border-[#dce5d9] bg-[#e6eee3]">
    <div className="relative">
      <svg viewBox="0 0 300 214" className="mx-auto h-[182px] w-full" role="img" aria-label={`Pratinjau tiga dimensi ${place.name}`}>
        <defs><pattern id="model-grid" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#95ad9b"/></pattern></defs>
        <rect width="300" height="214" fill="url(#model-grid)" />
        <path d="m33 141 117-52 117 52-117 52Z" fill="#d1e0d0" stroke="#a5bbab"/><path d="M91 115l117 52m0-52L91 167M62 128l117 52M238 128l-117 52M121 102l117 52m-59-52L62 154" stroke="#b2c8b7"/>
        {geometry.map((item,i) => <g key={i} stroke="#25473a" strokeWidth=".65" strokeLinejoin="round">
          {item.sides.sort((a,b)=>a.depth-b.depth).map((f,j)=><path key={j} d={f.path} fill={f.color}/>)}
          {item.top && <path d={item.top} fill="#a5c6a9" fillRule="evenodd"/>}
        </g>)}
      </svg>
      <span className="absolute left-3 top-3 rounded bg-paper px-2 py-1 text-xs font-extrabold tracking-widest">{place.imported ? 'SHP' : 'MODEL CONTOH'}</span>
    </div>
    <div className="flex h-11 items-center gap-2 border-t border-[#c9d9c9] px-3">
      <input className="h-11 min-w-0 flex-1 cursor-ew-resize accent-forest" type="range" min="0" max="359" value={angle} onChange={e=>setAngle(+e.target.value)} aria-label="Putar model 3D" />
      <span className="min-w-9 text-right text-sm font-bold tabular-nums">{angle}°</span>
      <button className="grid size-11 shrink-0 place-items-center rounded hover:bg-[#cdded1]" onClick={()=>setAngle(35)} aria-label="Reset rotasi"><Icon name="rotate" size={16}/></button>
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

function MapView({ visible, selected, onPick }: { visible: Place[]; selected: string; onPick: (id: string) => void }) {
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
      el.className = 'grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-forest'
      const dot = document.createElement('span')
      dot.style.background = markerColors[p.category]
      dot.className = 'grid size-8 place-items-center rounded-full border-2 border-white font-sans text-xs font-extrabold text-white shadow-md'
      dot.textContent = p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')
      el.append(dot)
      el.onclick = ()=>pick.current(p.id)
      markerButtons.current.set(p.id,el)
      return new maplibre.Marker({element:el}).setLngLat(p.position).addTo(map)
    })
    return () => { markers.forEach(m=>m.remove()); markerButtons.current.clear() }
  }, [visible, ready])
  useEffect(() => {
    markerButtons.current.forEach((button,id)=>{
      const current = id===selected
      button.setAttribute('aria-pressed',String(current))
      for (const token of ['ring-2','ring-forest','ring-offset-1']) button.firstElementChild?.classList.toggle(token,current)
      button.style.zIndex = current ? '1' : ''
    })
  }, [selected, visible, ready])

  const fallbackRegion = visible.some(p=>p.imported) ? (() => {
    const xs = visible.map(p=>p.position[0]), ys = visible.map(p=>p.position[1])
    const dx = Math.max(.001,(Math.max(...xs)-Math.min(...xs))*.18), dy = Math.max(.001,(Math.max(...ys)-Math.min(...ys))*.18)
    return { west:Math.min(...xs)-dx, east:Math.max(...xs)+dx, south:Math.min(...ys)-dy, north:Math.max(...ys)+dy }
  })() : region
  return <div className="relative min-h-[390px] overflow-hidden bg-[#e9ebdf] lg:min-h-[490px]">
    <div className="absolute inset-0"><MapBackdrop /></div>
    <div ref={host} aria-label="Peta interaktif 2D Surabaya" className={`absolute inset-0 ${ready ? '' : 'invisible'}`}/>
    {!ready && visible.map(p=><button key={p.id} onClick={()=>onPick(p.id)} aria-label={p.name} aria-pressed={p.id===selected} className="absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{left:`${(p.position[0]-fallbackRegion.west)/(fallbackRegion.east-fallbackRegion.west)*100}%`,top:`${(fallbackRegion.north-p.position[1])/(fallbackRegion.north-fallbackRegion.south)*100}%`}}><span style={{background:markerColors[p.category]}} className={`grid size-8 place-items-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-md ${p.id===selected ? 'ring-2 ring-forest ring-offset-1' : ''}`}>{p.imported ? 'S' : String(places.indexOf(p)+1).padStart(2,'0')}</span></button>)}
    <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-extrabold tracking-widest shadow-sm"><span className="size-2 rounded-full bg-[#39795c]"/> {ready ? 'PETA 2D' : failed ? 'PETA SKEMATIS' : 'MEMUAT PETA 2D'}</span>
    {ready && <div className="absolute right-3 top-3 grid overflow-hidden rounded-lg border border-forest/15 bg-white shadow-sm">
      {[['plus','Perbesar',()=>instance.current?.zoomIn({duration:0})],['minus','Perkecil',()=>instance.current?.zoomOut({duration:0})],['target','Atur ulang tampilan peta',()=>{if(instance.current) fit(instance.current,visible.some(p=>p.imported)?visible:places)}]].map(([icon,label,action])=><button key={String(icon)} aria-label={String(label)} onClick={action as ()=>void} className="grid size-11 place-items-center border-b border-forest/10 last:border-0 hover:bg-[#e7eee3]"><Icon name={String(icon)} size={17}/></button>)}
    </div>}
    {failed && !ready && <p role="status" className="absolute bottom-3 left-3 right-3 w-fit rounded bg-paper px-3 py-2 text-sm font-bold">Peta jaringan tidak tersedia. Titik tetap bisa dipilih.</p>}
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

function DestinationImage({ place }: { place: Place }) {
  const [failed,setFailed] = useState(false)
  return <div className="relative aspect-[1.45] overflow-hidden bg-[#264737]">
    {failed ? <div className="absolute inset-0 grid place-items-center text-paper"><Icon name="pin" size={36}/></div> : <img src={`/images/landmark-${place.image}.webp`} alt={`Ilustrasi ${place.name}`} loading="lazy" onError={()=>setFailed(true)} className="size-full object-cover transition-transform duration-500 group-hover:scale-105"/>}
    <span className="absolute bottom-3 left-3 rounded bg-paper px-2.5 py-1.5 text-xs font-extrabold tracking-wider uppercase">{place.category}</span>
  </div>
}

export default function App() {
  const [menu,setMenu] = useState(false)
  const [filter,setFilter] = useState<Filter>('Semua')
  const [selected,setSelected] = useState(places[0].id)
  const [imported,setImported] = useState<Place[]>([])
  const [status,setStatus] = useState('')
  const [loading,setLoading] = useState(false)
  const [heroFailed,setHeroFailed] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  const visible = useMemo(()=>[...places,...imported].filter(p=>filter==='Semua' || p.category===filter),[filter,imported])
  const active = visible.find(p=>p.id===selected) ?? visible[0]
  const nav = [['Beranda','#beranda'], ['Peta Interaktif','#peta'], ['Landmark','#landmark']]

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
      setSelected(results[0].id)
      setFilter('Impor')
      setStatus(`${results.length} bangunan dimuat untuk sesi ini (maks. 100 fitur pertama).`)
    } catch {
      setStatus('ZIP belum terbaca. Pastikan berisi .shp, .dbf, dan .prj yang sesuai serta geometri poligon.')
    } finally {
      setLoading(false)
    }
  }

  return <>
    <header id="beranda" className="relative z-10 border-b border-forest/10 bg-paper">
      <div className={`${shell} flex min-h-[78px] items-center justify-between gap-5`}>
        <Brand />
        <nav aria-label="Navigasi utama" className="hidden items-center gap-9 md:flex">{nav.map(([label,href],i)=><a key={href} href={href} className={`relative inline-flex min-h-11 items-center text-sm font-extrabold hover:text-[#ab3b16] ${i===0 ? 'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-flame' : ''}`}>{label}</a>)}</nav>
        <a href="#peta" className="hidden min-h-11 items-center gap-3 rounded-md bg-forest px-4 text-sm font-extrabold text-white hover:bg-[#28533f] sm:inline-flex">Jelajahi Kota <Icon name="diagonal" size={17}/></a>
        <button aria-expanded={menu} aria-controls="nav-mobile" aria-label={menu?'Tutup menu':'Buka menu'} onClick={()=>setMenu(!menu)} className="grid size-11 place-items-center rounded border border-forest/20 md:hidden"><Icon name={menu?'close':'menu'}/></button>
      </div>
      {menu && <nav id="nav-mobile" aria-label="Navigasi seluler" className={`${shell} absolute left-0 right-0 top-full grid border-b border-forest/15 bg-paper py-3 shadow-md md:hidden`}>{nav.map(([label,href])=><a key={href} href={href} onClick={()=>setMenu(false)} className="flex min-h-11 items-center font-extrabold">{label}</a>)}</nav>}
    </header>

    <main>
      <section aria-labelledby="hero-title" className="relative isolate flex min-h-[610px] items-end overflow-hidden bg-[#254535] text-white sm:min-h-[650px] lg:min-h-[640px]">
        {!heroFailed && <img src="/images/surabaya.webp" alt="" fetchPriority="high" onError={()=>setHeroFailed(true)} className="absolute inset-0 -z-30 size-full object-cover object-[60%_center] lg:object-[center_57%]"/>}
        <div className="absolute inset-0 -z-20 bg-[linear-gradient(90deg,rgba(7,23,17,.92),rgba(10,26,20,.59)_40%,rgba(10,26,20,.08)_81%)] max-sm:bg-[linear-gradient(90deg,rgba(7,23,17,.91),rgba(10,26,20,.46)_80%)]"/>
        <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,rgba(9,26,19,.73),transparent_45%)]"/>
        <div className={`${shell} relative flex flex-col justify-end pb-12 pt-16 sm:pb-15 lg:pb-[72px]`}>
          <div className="mb-5 flex w-fit items-center gap-2.5 rounded-full border border-white/40 bg-[#142e24]/75 px-3.5 py-2 text-sm font-extrabold tracking-[.135em]"><Icon name="pin" size={15}/> JAWA TIMUR, INDONESIA</div>
          <h1 id="hero-title" className="font-display text-[clamp(52px,17vw,106px)] leading-[.73] font-extrabold tracking-[-.035em] sm:text-[clamp(106px,12vw,172px)]">SURABAYA<span className="text-flame">.</span></h1>
          <p className="mt-5 font-display text-[clamp(30px,4.25vw,62px)] leading-[.94] font-bold tracking-[-.008em]">Kota Pahlawan, Kota Cerita.</p>
          <p className="mt-5 max-w-[435px] text-[15px] leading-[1.75] font-semibold sm:text-base">Dari jejak perjuangan hingga wajah kota hari ini. Kenali Surabaya lewat landmark, arsitektur, dan peta interaktif.</p>
          <div className="mt-7 flex flex-wrap gap-3 sm:mt-8">
            <a href="#peta" className="inline-flex min-h-[51px] items-center gap-5 rounded-md bg-flame px-5 text-sm font-extrabold text-[#1d251c] hover:bg-[#ff9a66]">Jelajahi Peta <Icon name="arrow" size={19}/></a>
            <a href="#landmark" className="inline-flex min-h-[51px] items-center gap-3 rounded-md border border-white/60 bg-[#142e24]/50 px-5 text-sm font-extrabold text-white hover:bg-[#142e24]">Lihat Landmark <Icon name="diagonal" size={17}/></a>
          </div>
          <div className="absolute bottom-[74px] right-[72px] hidden items-center gap-3 text-sm font-extrabold tracking-[.16em] lg:flex"><span className="h-px w-8 bg-flame"/> 7.2575° S &nbsp; 112.7521° E</div>
        </div>
      </section>
      <div className="border-b border-forest/15 bg-[#eef0e4]">
        <div className={`${shell} flex min-h-[65px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2`}>
          <span className="flex items-center gap-2.5 text-sm font-extrabold"><span className="size-2 rounded-full bg-[#c95024]"/> PORTOFOLIO KOTA <span className="hidden text-moss sm:inline">/ &nbsp; SURABAYA</span></span>
          <a className="inline-flex min-h-11 items-center gap-2.5 text-sm font-extrabold hover:text-[#a23816]" href="#peta">Mulai eksplorasi <Icon name="down" size={16}/></a>
        </div>
      </div>

      <section id="peta" aria-labelledby="map-title" className={`${shell} scroll-mt-6 pb-19 pt-14 sm:pt-[74px]`}>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <SectionTag>01 / Peta interaktif</SectionTag>
            <h2 id="map-title" className="mt-2 font-display text-[clamp(48px,7vw,90px)] leading-[.93] font-extrabold tracking-[-.025em] uppercase">Jelajahi Surabaya<span className="text-[#c64b20]">.</span></h2>
            <p className="mt-3 max-w-[550px] text-[15px] leading-relaxed font-semibold text-moss sm:text-base">Pilih titik di peta untuk melihat cerita tempat dan memutar model 3D-nya.</p>
          </div>
          <div>
            <input type="file" hidden ref={upload} accept=".zip,application/zip" onChange={e=>{void loadFile(e.target.files?.[0]);e.currentTarget.value=''}}/>
            <button type="button" disabled={loading} onClick={()=>upload.current?.click()} className="inline-flex min-h-11 items-center gap-2.5 rounded-md border border-forest/35 px-4 text-sm font-extrabold hover:bg-[#e7ece0] disabled:cursor-wait"><Icon name="upload" size={17}/> Impor ZIP SHP</button>
          </div>
        </div>
        {status && <p role="status" className="mt-4 rounded-lg border border-forest/20 bg-[#e9eee3] px-4 py-3 text-sm font-bold">{status}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-2" aria-label="Filter landmark">
          {[...filters,...(imported.length ? ['Impor' as const] : [])].map(f=><button type="button" key={f} onClick={()=>setFilter(f)} aria-pressed={filter===f} className={`min-h-11 rounded-full border px-4 text-sm font-extrabold ${filter===f ? 'border-forest bg-forest text-white' : 'border-forest/20 hover:bg-[#e7ece0]'}`}>{f}</button>)}
          <span className="ml-auto py-2 text-sm font-extrabold text-moss">{visible.length} titik</span>
        </div>
        <div className="mt-4 grid overflow-hidden rounded-2xl border border-forest/15 bg-[#fffdf7] lg:grid-cols-[minmax(0,1fr)_340px]">
          <MapView visible={visible} selected={active?.id ?? ''} onPick={setSelected}/>
          <aside aria-label="Detail landmark" className="flex flex-col gap-3 border-t border-forest/15 p-4 sm:p-5 lg:border-t-0 lg:border-l">
            {active && <>
              <p className="flex items-center gap-2 text-sm font-extrabold"><Icon name="cube" size={17}/> PREVIEW 3D</p>
              <Model key={active.id} place={active}/>
              <p className="flex items-center gap-2 text-xs font-extrabold tracking-wider uppercase"><span className="size-2 rounded-full" style={{background:markerColors[active.category]}}/>{active.category} <span aria-hidden="true">/</span> {active.area}</p>
              <h3 className="font-display text-4xl leading-[.95] font-extrabold">{active.name}</h3>
              <p className="text-sm leading-relaxed font-semibold text-moss">{active.description}</p>
              <label className="mt-auto grid gap-1 text-sm font-extrabold">Pilih landmark
                <select value={active.id} onChange={e=>setSelected(e.target.value)} className="min-h-11 min-w-0 rounded-md border border-forest/25 bg-paper px-3 text-sm font-semibold">{visible.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
              </label>
            </>}
          </aside>
        </div>
        <details className="mt-4 rounded-lg border border-forest/15 bg-[#eef0e4] px-4">
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-extrabold">Panduan impor shapefile</summary>
          <p className="pb-4 text-sm leading-relaxed font-semibold text-moss">Unggah ZIP hingga 15 MB berisi file poligon <strong>.shp</strong>, <strong>.dbf</strong>, dan <strong>.prj</strong> dengan nama dasar yang sama. Jika tidak ada .prj, koordinat harus WGS84. Atribut <strong>height</strong> atau <strong>tinggi</strong> dibaca sebagai meter; tanpa tinggi, model memakai jumlah lantai × 3 m atau asumsi 10 m. Berkas diproses di browser dan tidak disimpan setelah halaman dimuat ulang.</p>
        </details>
      </section>

      <section id="landmark" aria-labelledby="landmark-title" className="scroll-mt-0 border-t border-forest/15 bg-[#eef0e4]">
        <div className={`${shell} py-15 sm:py-20`}>
          <SectionTag>02 / Ikon kota</SectionTag>
          <h2 id="landmark-title" className="mt-2 font-display text-[clamp(48px,7vw,88px)] leading-none font-extrabold tracking-[-.025em] uppercase">Landmark Pilihan<span className="text-[#c64b20]">.</span></h2>
          <p className="mt-2 text-base leading-relaxed font-semibold text-moss">Tiga sudut kota, tiga cerita yang berbeda.</p>
          <div className="mt-7 grid gap-5 md:grid-cols-3">
            {places.filter(p=>p.image!==undefined).map(p=><a href="#peta" key={p.id} onClick={()=>{setFilter('Semua');setSelected(p.id)}} className="group overflow-hidden rounded-xl border border-forest/15 bg-paper">
              <DestinationImage place={p}/>
              <div className="flex items-start justify-between gap-3 p-5">
                <div><p className="text-sm font-extrabold text-moss">{p.area}</p><h3 className="mt-1 font-display text-[34px] leading-[.95] font-extrabold">{p.name}</h3><p className="mt-2 text-sm leading-relaxed font-semibold text-moss">{p.description}</p></div>
                <span className="grid size-11 shrink-0 place-items-center rounded-full border border-forest/25 group-hover:bg-forest group-hover:text-white"><Icon name="diagonal" size={17}/></span>
              </div>
            </a>)}
          </div>
        </div>
      </section>
    </main>
    <footer className="bg-forest text-paper">
      <div className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-9`}>
        <Brand />
        <p className="text-sm font-semibold text-[#e1e9df]">Portofolio Kota Surabaya · Visual landmark bersifat ilustratif</p>
        <a href="#beranda" className="inline-flex min-h-11 items-center gap-2 text-sm font-extrabold hover:underline">Kembali ke atas <Icon name="diagonal" size={17}/></a>
      </div>
    </footer>
  </>
}
